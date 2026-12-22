<script lang="ts">
  // Actions officielles du jeu (TriggerGameAction du SDK). Règle de la licence : une action part
  // seulement quand le joueur appuie sur un bouton, jamais toute seule. Verrouillé par défaut :
  // il faut garder le cadenas appuyé 1 s pour déverrouiller (évite les appuis accidentels).
  // Il se reverrouille après 60 s sans appui.
  // Le menu : les familles à gauche (avec leur picto et leur nombre d'actions), les actions à droite,
  // nommées en français d'après les textes du jeu, une recherche, et des favoris gardés sur ce PC.
  import { onDestroy } from 'svelte';
  import { Tuile, Alerte } from '@copilote/ui';
  import type { ActionJeu } from '@copilote/domaine';
  import { api, type StatutAction } from '../lib/api';
  import { etat } from '../lib/etat.svelte';
  import { FAMILLES, filtrerActions, preparerActions, type ActionMenu } from '../lib/actions';

  const LIBELLES: Record<StatutAction, string> = {
    ok: 'Envoyée', inconnue: 'Inconnue du jeu', carte_inactive: 'Pas disponible ici (mauvais siège ou mode)',
    trop_rapide: 'Trop rapide, réessaie', echec: 'Refusée par le jeu', maintien_interdit: 'Ne se maintient pas',
    bloquee: 'Bloquée par le jeu',
  };

  // Pictos des familles : tracés au trait, dessinés pour l'app.
  const PICTOS: Record<string, string> = {
    favoris: 'M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.8z',
    vol: 'M12 3l7 17-7-4-7 4z',
    energie: 'M13 3L5 13.5h6L10 21l9-11h-6.5z',
    combat: 'M12 4v4M12 16v4M4 12h4M16 12h4M12 6.5a5.5 5.5 0 1 0 0 11a5.5 5.5 0 1 0 0-11',
    ciblage: 'M12 12L18 6M12 3.5a8.5 8.5 0 1 0 8.5 8.5M12 8a4 4 0 1 0 4 4',
    metiers: 'M4 20L14.5 9.5M9 5c4-1.5 8 .5 10.5 5.5M12.5 7.5l4 4',
    bord: 'M4 5.5h16v10H4zM9 19.5h6M12 15.5v4',
    pied: 'M12 3.5a2.2 2.2 0 1 0 0 4.4a2.2 2.2 0 1 0 0-4.4M8 21l1.5-6-1.5-4.5 4-1.5 4 1.5-1.5 4.5L16 21M12 15v6',
    sol: 'M3.5 14.5l2-5.5h10l5 3v2.5zM7.5 14.5a2 2 0 1 0 0 4a2 2 0 1 0 0-4M16.5 14.5a2 2 0 1 0 0 4a2 2 0 1 0 0-4',
    vue: 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM12 9.3a2.7 2.7 0 1 0 0 5.4a2.7 2.7 0 1 0 0-5.4',
    social: 'M4 5h16v10.5h-8.5L7 19.5v-4H4z',
    autres: 'M6 12h.01M12 12h.01M18 12h.01',
  };

  let actions: ActionJeu[] = $state([]);
  let deverrouille = $state(false);
  let progression = $state(0);
  let rappelVerrou = $state(false);
  let retours = $state<Record<string, { texte: string; ok: boolean }>>({});
  let recherche = $state('');
  let familleChoisie = $state<string | null>(null);
  let minuteurMaintien: ReturnType<typeof setInterval> | undefined;
  let minuteurVerrou: ReturnType<typeof setTimeout> | undefined;

  // Favoris : gardés sur ce PC, par identifiant d'action.
  const CLE_FAVORIS = 'copilote.actions.favoris';
  let favoris = $state<string[]>(lireFavoris());
  function lireFavoris(): string[] {
    try {
      const f = JSON.parse(localStorage.getItem(CLE_FAVORIS) ?? '[]');
      return Array.isArray(f) ? f.filter((x) => typeof x === 'string') : [];
    } catch {
      return [];
    }
  }
  function basculerFavori(nom: string) {
    favoris = favoris.includes(nom) ? favoris.filter((f) => f !== nom) : [...favoris, nom];
    localStorage.setItem(CLE_FAVORIS, JSON.stringify(favoris));
  }

  // Recharge la liste quand le jeu (ou la démo) commence à accepter les actions.
  $effect(() => {
    if (etat.actionsDisponibles) api.actionsJeu().then((a) => (actions = a)).catch(() => (actions = []));
    else actions = [];
  });

  const menu = $derived(preparerActions(actions));
  const familles = $derived([
    { id: 'favoris', nom: 'Favoris', nombre: menu.filter((a) => favoris.includes(a.nom)).length },
    ...FAMILLES.map((f) => ({ id: f.id, nom: f.nom, nombre: menu.filter((a) => a.famille === f.id).length })).filter((f) => f.nombre > 0),
  ]);
  // Sans choix du joueur : les favoris s'il y en a, sinon la première famille qui a des actions.
  const famille = $derived(
    familleChoisie && familles.some((f) => f.id === familleChoisie) ? familleChoisie : familles[0].nombre > 0 ? 'favoris' : familles[1]?.id ?? 'favoris',
  );
  const visibles = $derived(
    recherche.trim() ? filtrerActions(menu, recherche) : famille === 'favoris' ? menu.filter((a) => favoris.includes(a.nom)) : menu.filter((a) => a.famille === famille),
  );
  const groupes = $derived.by(() => {
    const m = new Map<string, ActionMenu[]>();
    for (const a of visibles) m.set(a.groupe, [...(m.get(a.groupe) ?? []), a]);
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

  async function envoyer(a: ActionMenu) {
    if (!deverrouille) {
      // on montre le cadenas plutôt que de laisser un bouton muet
      rappelVerrou = true;
      setTimeout(() => (rappelVerrou = false), 900);
      return;
    }
    rearmerVerrou();
    let retour: { texte: string; ok: boolean };
    try {
      const statut = await api.declencherAction(a.nom);
      retour = { texte: LIBELLES[statut] ?? statut, ok: statut === 'ok' };
    } catch (e) {
      retour = { texte: String(e), ok: false };
    }
    retours[a.nom] = retour;
    setTimeout(() => { if (retours[a.nom] === retour) delete retours[a.nom]; }, retour.ok ? 1800 : 5000);
  }

  onDestroy(() => { clearInterval(minuteurMaintien); clearTimeout(minuteurVerrou); });
</script>

<Tuile etiquette="Actions">
  {#if !etat.actionsDisponibles}
    <Alerte>Le jeu n'accepte pas encore d'actions. Dans le jeu : Options › Comms, FOIP, VR &amp; Head Tracking › active « Game Telemetry » et « Game Telemetry Actions ». Ou essaie la démo.</Alerte>
  {:else}
    <div class="haut">
      <input type="search" class="recherche" placeholder="Chercher une action : phares, train, portes…" aria-label="Chercher une action" bind:value={recherche} />
      <button type="button" class={{ verrou: true, ouvert: deverrouille, rappel: rappelVerrou }} style:--p={progression}
        onpointerdown={debutMaintien} onpointerup={finMaintien} onpointerleave={finMaintien}
        aria-label={deverrouille ? 'Verrouiller les actions' : 'Garder appuyé 1 seconde pour déverrouiller'}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d={deverrouille ? 'M7 11V8a5 5 0 0 1 9.6-2M5.5 11h13v9h-13z' : 'M7 11V8a5 5 0 0 1 10 0v3M5.5 11h13v9h-13z'} /></svg>
        <span>{deverrouille ? 'Déverrouillé, toucher pour verrouiller' : 'Verrouillé : garde appuyé 1 s'}</span>
      </button>
    </div>

    <div class="menu">
      <nav aria-label="Familles d'actions">
        {#each familles as f (f.id)}
          <button type="button" class={{ famille: true, choisie: !recherche.trim() && f.id === famille }} aria-pressed={!recherche.trim() && f.id === famille}
            onclick={() => { familleChoisie = f.id; recherche = ''; }}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d={PICTOS[f.id] ?? PICTOS.autres} /></svg>
            <span>{f.nom}</span>
            <b>{f.nombre}</b>
          </button>
        {/each}
      </nav>

      <div class="liste">
        {#if recherche.trim()}<p class="titre-liste">{visibles.length} action{visibles.length > 1 ? 's' : ''} pour « {recherche.trim()} »</p>{/if}
        {#each groupes as [groupe, liste] (groupe)}
          <section>
            <h3>{groupe}</h3>
            <div class="grille">
              {#each liste as a (a.nom)}
                <div class={['action', { envoyee: retours[a.nom]?.ok, refusee: retours[a.nom] && !retours[a.nom].ok, verrouillee: !deverrouille }]}>
                  <button type="button" class="lancer" onclick={() => envoyer(a)}>
                    <span class="libelle">{a.libelle}</span>
                    {#if retours[a.nom]}<span class="retour" role="status">{retours[a.nom].texte}</span>
                    {:else if a.detail}<span class="detail">{a.detail}</span>{/if}
                  </button>
                  <button type="button" class={{ etoile: true, mise: favoris.includes(a.nom) }} aria-pressed={favoris.includes(a.nom)}
                    aria-label={favoris.includes(a.nom) ? `Retirer ${a.libelle} des favoris` : `Mettre ${a.libelle} en favori`} onclick={() => basculerFavori(a.nom)}>
                    <svg viewBox="0 0 24 24" aria-hidden="true"><path d={PICTOS.favoris} /></svg>
                  </button>
                </div>
              {/each}
            </div>
          </section>
        {:else}
          <p class="doux">
            {#if recherche.trim()}Aucune action ne correspond. Essaie un autre mot.
            {:else if famille === 'favoris'}Pas encore de favori. Touche l'étoile d'une action pour la garder ici.
            {:else}Le jeu n'a proposé aucune action pour l'instant.{/if}
          </p>
        {/each}
      </div>
    </div>
  {/if}
</Tuile>

<style>
  .haut { display: flex; align-items: center; gap: var(--e-3); flex-wrap: wrap; }
  .recherche { flex: 1 1 260px; min-width: 0; }
  .verrou { position: relative; overflow: hidden; display: inline-flex; align-items: center; gap: 10px; padding: 0 var(--e-5) 0 var(--e-4); font-weight: 600; user-select: none; touch-action: none; }
  .verrou::before { content: ''; position: absolute; inset: 0; width: calc(var(--p) * 100%); background: rgba(233, 172, 76, 0.35); }
  .verrou > * { position: relative; }
  .verrou.ouvert { background: var(--c-accent-fond); box-shadow: inset 0 0 0 1px var(--c-accent); color: var(--c-accent-texte); }
  .verrou.rappel { box-shadow: inset 0 0 0 2px var(--c-accent); animation: rappel 450ms var(--courbe) 2; }
  @keyframes rappel { 50% { transform: translateX(4px); } }
  svg { width: 22px; height: 22px; flex: none; fill: none; stroke: currentColor; stroke-width: 1.6; stroke-linecap: round; stroke-linejoin: round; }

  .menu { display: grid; grid-template-columns: minmax(200px, 250px) 1fr; gap: var(--e-5); margin-top: var(--e-4); align-items: start; }
  nav { display: flex; flex-direction: column; gap: 4px; position: sticky; top: 0; }
  .famille { display: grid; grid-template-columns: auto 1fr auto; align-items: center; gap: 12px; min-height: 46px; padding: 0 14px; border-radius: var(--r-moyen); background: none; box-shadow: none; text-align: left; color: var(--c-texte); font-weight: 500; }
  .famille:hover { background: rgba(241, 232, 216, 0.05); }
  .famille b { min-width: 2em; padding: 1px 8px; border-radius: var(--r-pilule); background: var(--c-creux); color: var(--c-texte-doux); font-size: var(--t-legende); font-weight: 600; text-align: center; font-variant-numeric: tabular-nums; }
  .famille.choisie { background: var(--c-accent); color: var(--c-sur-accent); font-weight: 650; }
  .famille.choisie b { background: rgba(28, 21, 11, 0.18); color: var(--c-sur-accent); }

  .liste { min-width: 0; display: flex; flex-direction: column; gap: var(--e-4); }
  .titre-liste { margin: 0; color: var(--c-texte-doux); }
  h3 { margin: 0 0 var(--e-2); font: inherit; font-size: var(--t-petit); color: var(--c-texte-doux); }
  .grille { display: grid; grid-template-columns: repeat(auto-fill, minmax(210px, 1fr)); gap: var(--e-2); }
  /* Une action : un grand bouton pour l'envoyer, une étoile à part pour la garder en favori. */
  .action { position: relative; display: flex; }
  .lancer { flex: 1; min-height: 64px; display: flex; flex-direction: column; align-items: flex-start; justify-content: center; gap: 2px; padding: 10px 46px 10px 16px; border-radius: var(--r-moyen); text-align: left; line-height: 1.2; white-space: normal; }
  .lancer:hover { box-shadow: inset 0 0 0 1px var(--c-accent); }
  .libelle { font-weight: 600; color: var(--c-texte-fort); }
  .detail, .retour { font-size: var(--t-legende); font-weight: 400; color: var(--c-texte-doux); }
  .verrouillee .libelle { color: var(--c-texte); }
  .envoyee .lancer { box-shadow: inset 0 0 0 1px var(--c-ok); background: var(--c-ok-fond); }
  .envoyee .retour { color: var(--c-ok); }
  .refusee .lancer { box-shadow: inset 0 0 0 1px var(--c-accent); }
  .refusee .retour { color: var(--c-accent-texte); }
  .etoile { position: absolute; top: 50%; right: 8px; transform: translateY(-50%); width: 34px; min-height: 34px; height: 34px; padding: 0; display: grid; place-items: center; border-radius: 50%; background: none; box-shadow: none; color: var(--c-texte-discret); }
  .etoile:hover { color: var(--c-accent-texte); background: rgba(241, 232, 216, 0.06); }
  .etoile svg { width: 18px; height: 18px; }
  .etoile.mise { color: var(--c-accent); }
  .etoile.mise svg { fill: currentColor; }
  .doux { margin: 0; color: var(--c-texte-doux); }

  @container (max-width: 700px) {
    .menu { grid-template-columns: 1fr; }
    nav { flex-direction: row; flex-wrap: wrap; position: static; }
    .famille { grid-template-columns: auto auto auto; }
  }
</style>
