<script lang="ts">
  // Actions officielles du jeu (TriggerGameAction du SDK). Règle de la licence : une action part
  // seulement quand le joueur appuie sur un bouton, jamais toute seule. Verrouillé par défaut :
  // il faut garder le cadenas appuyé 1 s pour déverrouiller (évite les appuis accidentels).
  // Il se reverrouille après 60 s sans appui.
  import { onDestroy } from 'svelte';
  import { Tuile, Alerte } from '@copilote/ui';
  import type { ActionJeu } from '@copilote/domaine';
  import { api, type StatutAction } from '../lib/api';
  import { etat } from '../lib/etat.svelte';

  const LIBELLES: Record<StatutAction, string> = {
    ok: 'envoyée', inconnue: 'inconnue du jeu', carte_inactive: 'pas disponible ici (mauvais siège ou mode)',
    trop_rapide: 'trop rapide, réessaie', echec: 'refusée par le jeu', maintien_interdit: 'ne se maintient pas',
    bloquee: 'bloquée par le jeu',
  };

  let actions: ActionJeu[] = $state([]);
  let deverrouille = $state(false);
  let progression = $state(0);
  let dernier: { nom: string; statut: string } | null = $state(null);
  let minuteurMaintien: ReturnType<typeof setInterval> | undefined;
  let minuteurVerrou: ReturnType<typeof setTimeout> | undefined;

  // Recharge la liste quand le jeu (ou la démo) commence à accepter les actions.
  $effect(() => {
    if (etat.actionsDisponibles) api.actionsJeu().then((a) => (actions = a)).catch(() => (actions = []));
    else actions = [];
  });

  const groupes = $derived.by(() => {
    const m = new Map<string, ActionJeu[]>();
    for (const a of actions) m.set(a.categorie, [...(m.get(a.categorie) ?? []), a]);
    return [...m.entries()];
  });

  function rearmerVerrou() {
    clearTimeout(minuteurVerrou);
    minuteurVerrou = setTimeout(() => (deverrouille = false), 60_000);
  }

  function debutMaintien() {
    if (deverrouille) { deverrouille = false; return; }
    const debut = Date.now();
    clearInterval(minuteurMaintien);
    minuteurMaintien = setInterval(() => {
      progression = Math.min(1, (Date.now() - debut) / 1000);
      if (progression >= 1) {
        finMaintien();
        deverrouille = true;
        rearmerVerrou();
      }
    }, 50);
  }

  function finMaintien() {
    clearInterval(minuteurMaintien);
    progression = 0;
  }

  async function envoyer(a: ActionJeu) {
    if (!deverrouille) return;
    rearmerVerrou();
    try {
      const statut = await api.declencherAction(a.nom);
      dernier = { nom: a.nom, statut: LIBELLES[statut] ?? statut };
    } catch (e) {
      dernier = { nom: a.nom, statut: String(e) };
    }
  }

  const joli = (nom: string) => nom.replace(/^v_|^pc_/, '').replaceAll('_', ' ');

  onDestroy(() => { clearInterval(minuteurMaintien); clearTimeout(minuteurVerrou); });
</script>

<Tuile etiquette="Actions">
  {#if !etat.actionsDisponibles}
    <Alerte>Le jeu n'accepte pas encore d'actions. Dans le jeu : Options › Comms, FOIP, VR &amp; Head Tracking › active « Game Telemetry » et « Game Telemetry Actions ». Ou essaie la démo.</Alerte>
  {:else}
    <div class="haut">
      <button type="button" class={{ verrou: true, ouvert: deverrouille }} style:--p={progression}
        onpointerdown={debutMaintien} onpointerup={finMaintien} onpointerleave={finMaintien}
        aria-label={deverrouille ? 'Verrouiller les actions' : 'Garder appuyé 1 seconde pour déverrouiller'}>
        {deverrouille ? 'Déverrouillé · toucher pour verrouiller' : 'Verrouillé · garder appuyé 1 s'}
      </button>
      {#if dernier}<span class="statut">{joli(dernier.nom)} : {dernier.statut}</span>{/if}
    </div>
    {#each groupes as [categorie, liste] (categorie)}
      <h3>{categorie}</h3>
      <div class="grille">
        {#each liste as a (a.nom)}
          <button type="button" disabled={!deverrouille} onclick={() => envoyer(a)}>{joli(a.nom)}</button>
        {/each}
      </div>
    {:else}
      <span class="doux">Le jeu n'a proposé aucune action pour l'instant.</span>
    {/each}
  {/if}
</Tuile>

<style>
  .haut { display: flex; align-items: center; gap: var(--e-3); flex-wrap: wrap; }
  .verrou { position: relative; overflow: hidden; min-height: var(--cible, 44px); padding: 0 var(--e-4); border-radius: var(--r-pilule); border: 1px solid var(--c-trait-fort); background: var(--c-fond); color: var(--c-texte); font: inherit; font-weight: 600; cursor: pointer; user-select: none; touch-action: none; }
  .verrou::before { content: ''; position: absolute; inset: 0; width: calc(var(--p) * 100%); background: var(--c-accent-fond); z-index: 0; }
  .verrou.ouvert { border-color: var(--c-accent); color: var(--c-accent-texte); }
  .statut { color: var(--c-texte-doux); font-size: var(--t-petit); }
  h3 { margin: var(--e-3) 0 0; font-size: var(--t-legende); text-transform: uppercase; letter-spacing: 0.08em; color: var(--c-texte-discret); }
  .grille { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: var(--e-2); }
  .grille button { min-height: var(--cible, 44px); border-radius: var(--r-moyen); border: 1px solid var(--c-trait-fort); background: var(--c-surface); color: var(--c-texte); font: inherit; cursor: pointer; text-transform: capitalize; }
  .grille button:hover:not(:disabled) { border-color: var(--c-accent); }
  .grille button:disabled { opacity: 0.45; cursor: not-allowed; }
  .doux { color: var(--c-texte-doux); }
</style>
