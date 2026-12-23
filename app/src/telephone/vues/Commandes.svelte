<script lang="ts">
  // Les actions du jeu en grosses touches : l'énergie d'abord, puis les favoris choisis sur le PC et
  // les familles d'actions que le jeu propose. Une action ne part que d'un appui, verrou ouvert.
  import { Icone, type NomIcone } from '@copilote/ui';
  import type { Energie } from '@copilote/domaine';
  import { FAMILLES, preparerActions } from '../../lib/actions';
  import { commande, envoyer, MAINTIEN_MS, proposee, RACCOURCIS, suivreActions } from '../../lib/commande.svelte';
  import { etat } from '../../lib/etat.svelte';
  import { carnet, liaison } from '../liaison.svelte';
  import Touche from '../Touche.svelte';

  $effect(suivreActions);

  const menu = $derived(preparerActions(commande.actions));
  const choix = $derived([
    { id: 'energie-vaisseau', nom: 'Énergie' },
    { id: 'favoris', nom: 'Favoris' },
    ...FAMILLES.filter((f) => menu.some((a) => a.famille === f.id)).map(({ id, nom }) => ({ id, nom: id === 'energie' ? 'Systèmes' : nom })),
  ]);
  let choisi = $state('energie-vaisseau');
  const actif = $derived(choix.some((c) => c.id === choisi) ? choisi : 'energie-vaisseau');
  const visibles = $derived(menu.filter((a) => (actif === 'favoris' ? carnet.favoris.includes(a.nom) : a.famille === actif)));

  const GROUPES: { id: keyof typeof RACCOURCIS.energie.groupes; cle: keyof Energie; nom: string; icone: NomIcone }[] = [
    { id: 'moteurs', cle: 'moteurs', nom: 'Moteurs', icone: 'moteurs' },
    { id: 'boucliers', cle: 'generateursBoucliers', nom: 'Boucliers', icone: 'coque' },
    { id: 'armes', cle: 'armes', nom: 'Armes', icone: 'armes' },
  ];
  const e = $derived(etat.vaisseau?.energie ?? null);
  const retourDe = (id: (typeof GROUPES)[number]['id']) => Object.values(RACCOURCIS.energie.groupes[id]).map((n) => commande.retours[n]).find(Boolean) ?? null;
  async function appuyer(nom: string, maintienMs?: number) {
    const r = await envoyer(nom, maintienMs);
    if (r) navigator.vibrate?.(r.ok ? 25 : [30, 60, 30]);
  }
</script>

{#if !liaison.actions || !etat.actionsDisponibles}
  <div class="t-bloc message">
    <h2>{liaison.actions ? 'Le jeu n\'accepte pas d\'actions' : 'Actions coupées sur le PC'}</h2>
    <p>{liaison.actions ? 'Dans le jeu : Options › Comms, FOIP, VR & Head Tracking, active « Game Telemetry » et « Game Telemetry Actions ».' : 'Pour les autoriser : Copilote sur le PC, Paramètres › Téléphone.'}</p>
  </div>
{:else}
  <div class="actions">
    <div class="choix" role="group" aria-label="Familles d'actions">
      {#each choix as c (c.id)}<button type="button" class={{ actif: c.id === actif }} aria-pressed={c.id === actif} onclick={() => (choisi = c.id)}>{c.nom}</button>{/each}
    </div>
    {#if actif === 'energie-vaisseau'}
      <div class="energie">
        {#each GROUPES as g (g.id)}
          {const a = $derived(RACCOURCIS.energie.groupes[g.id])}
          {const allume = $derived(e ? e[g.cle] : null)}
          {const retour = $derived(retourDe(g.id))}
          <section class={['t-bloc', { eteint: allume === false }]} aria-label="Énergie : {g.nom}">
            <button type="button" class="nom" disabled={!proposee(a.bascule)} aria-pressed={allume ?? undefined} onclick={() => appuyer(a.bascule)}>
              <Icone nom={g.icone} taille={24} />
              <span><b>{g.nom}</b><small class={retour ? (retour.ok ? 'c-ton-ok' : 'c-ton-attention') : ''}>{retour ? retour.texte : allume == null ? 'État non transmis' : allume ? 'En marche' : 'Éteint'}</small></span>
              {#if allume != null}<i class={['c-inter', { allume }]}></i>{/if}
            </button>
            <button type="button" disabled={!proposee(a.moins)} aria-label="Moins : {g.nom}" onclick={() => appuyer(a.moins)}><Icone nom="moins" taille={26} /></button>
            <button type="button" disabled={!proposee(a.plus)} aria-label="Plus : {g.nom}" onclick={() => appuyer(a.plus)}><Icone nom="plus" taille={26} /></button>
            <button type="button" class="max" disabled={!proposee(a.max)} onclick={() => appuyer(a.max, MAINTIEN_MS)}>Max</button>
          </section>
        {/each}
        <div class="communes">
          <Touche nom="Remettre à égalité" icone="auto" action={RACCOURCIS.energie.remise} />
          <Touche nom="Toute l'alimentation" icone="energie" action={RACCOURCIS.energie.tout} allume={e?.centrales ?? null} mot={e ? (e.centrales ? 'En marche' : 'Éteinte') : null} />
        </div>
      </div>
    {:else}
      <div class="grille t-defile">
        {#each visibles as a (a.nom)}<Touche nom={a.libelle} action={a.nom} mot={a.detail} />
        {:else}<p class="vide">{actif === 'favoris' ? 'Pas encore de favori. Sur le PC, écran Actions, touche l\'étoile d\'une action : elle arrive ici.' : 'Le jeu n\'en propose aucune en ce moment.'}</p>{/each}
      </div>
    {/if}
  </div>
{/if}

<style>
  .actions { height: 100%; display: grid; grid-template-rows: auto minmax(0, 1fr); gap: 8px; }
  .choix { display: flex; gap: 6px; overflow-x: auto; scrollbar-width: none; overscroll-behavior: contain; touch-action: pan-x; }
  .choix button { flex: none; min-height: 2.9rem; padding: 0 1rem; font-size: 1.02rem; }
  .energie { display: grid; grid-template-rows: repeat(3, minmax(0, 1fr)) minmax(3.4rem, 0.7fr); gap: 8px; min-height: 0; }
  section { display: grid; grid-template-columns: minmax(0, 2.4fr) repeat(3, minmax(0, 1fr)); gap: 8px; padding: 6px; }
  section button { min-height: 0; height: 100%; display: grid; place-items: center; padding: 0; }
  section .nom { display: flex; align-items: center; gap: 0.7rem; padding: 0 0.8rem; text-align: left; background: none; box-shadow: none; color: var(--c-ok); }
  .nom span { flex: 1; min-width: 0; display: grid; line-height: 1.15; }
  .nom b { font-size: 1.2rem; font-weight: 600; color: var(--c-texte-fort); }
  small { font-size: 0.95rem; font-weight: 500; color: var(--c-texte-doux); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .eteint { box-shadow: inset 0 0 0 1.5px rgba(255, 195, 90, 0.5); }
  .eteint .nom { color: var(--c-attention); }
  .max { font-size: 1.15rem; font-weight: 650; color: var(--c-accent-texte); background: var(--c-accent-fond); }
  section button:active:not(:disabled) { background: rgba(127, 208, 255, 0.3); }
  .c-inter { transform: scale(1.25); margin-right: 0.3rem; }
  .communes { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  .grille { display: grid; grid-template-columns: repeat(auto-fill, minmax(10.5rem, 1fr)); grid-auto-rows: minmax(3.9rem, max-content); gap: 8px; align-content: start; }
  .vide { grid-column: 1 / -1; margin: 1rem; font-size: 1.1rem; color: var(--c-texte-doux); text-align: center; text-wrap: balance; }
  .message { height: 100%; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 0.6rem; text-align: center; text-wrap: balance; }
  .message h2 { margin: 0; }
  .message p { margin: 0; max-width: 34rem; font-size: 1.15rem; color: var(--c-texte-doux); }
  /* Debout, le nom passe au-dessus de ses trois boutons. */
  @media (orientation: portrait) {
    .energie { grid-template-rows: repeat(3, minmax(7.5rem, 10rem)) minmax(3.6rem, 5rem); align-content: start; }
    section { grid-template: minmax(0, 1fr) minmax(0, 1.1fr) / repeat(3, minmax(0, 1fr)); }
    section .nom { grid-column: 1 / -1; }
  }
</style>
