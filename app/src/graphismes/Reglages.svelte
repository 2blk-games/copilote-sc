<script lang="ts">
  // Trois points de départ, puis chaque réglage du jeu. Tout attend un clic sur « Enregistrer dans le jeu ».
  import { Alerte, ListeDeroulante, Pastille } from '@copilote/ui';
  import { changements, conseil, nomNiveau, objectifConseille, objectifEnPlace, type Reglage } from '@copilote/graphismes';
  import { controle } from '../lib/controle.svelte';
  import { graphismes as g, paquet } from '../lib/graphismes.svelte';

  const vram = $derived(g.vue?.materiel?.vramMo ?? null);
  const modifs = $derived(changements(g.enPlace, g.valeurs));
  const nModifs = $derived(Object.keys(modifs).length);
  const enPlace = $derived(objectifEnPlace(paquet, g.enPlace, vram)?.id);
  const choisi = $derived(objectifEnPlace(paquet, g.valeurs, vram)?.id);
  const conseille = $derived(objectifConseille(paquet, g.diagnostic.limite, vram));
  const nChanges = $derived(Object.keys(g.changesDepuis).length);
  const version = $derived(controle.faits?.installe?.version ?? g.vue?.bilans[0]?.version ?? null);
  const GOUTS = ['VSync', 'MotionBlur', 'FilmGrain', 'ChromaticAberration', 'GameTelemetryDebugInfo'];
  const niveaux = paquet.reglages.filter((r) => r.type === 'niveau');
  const bascules = GOUTS.map((id) => paquet.reglages.find((r) => r.id === id)!);
  const CHARGES = { carte: 'carte graphique', processeur: 'processeur', memoire: 'mémoire vidéo' };

  const ecarts = (id: string) => Object.keys(changements(g.enPlace, { ...g.enPlace, ...conseil(paquet, paquet.objectifs.liste.find((o) => o.id === id)!, vram) })).length;
  const profils = $derived(paquet.objectifs.liste.map((o) => ({ o, n: ecarts(o.id) })));
  const choix = (r: Reglage) => [...(r.niveaux.includes(r.defaut) ? [] : [r.defaut]), ...r.niveaux].map((n) => ({ id: String(n), nom: nomNiveau(paquet, r, n) }));
</script>

{#if version && !paquet.constructions.includes(version)}
  <Alerte>Ces conseils ont été établis pour la version {paquet.constructions.at(-1)} du jeu, le tien est en {version}. Fais un essai avant et après pour vérifier qu'ils tiennent toujours.</Alerte>
{/if}
{#if g.vue?.jeuOuvert}<Alerte>Star Citizen est ouvert. Prépare tes réglages ici, puis ferme-le pour les enregistrer.</Alerte>{/if}

{#if nChanges}
  <Alerte>
    <div class="depuis">
      <span>{nChanges > 1 ? `${nChanges} réglages que tu avais choisis ont changé` : `« ${paquet.reglages.find((r) => r.id in g.changesDepuis)?.nom} », que tu avais choisi, a changé`} depuis, dans le jeu ou par une mise à jour. Le Copilote n'y touche pas sans toi.</span>
      <button type="button" onclick={() => Object.assign(g.valeurs, g.changesDepuis)}>Reprendre mes choix</button>
      <button type="button" onclick={() => g.garder({ voulus: {} })}>Garder ceux du jeu</button>
    </div>
  </Alerte>
{/if}

<section>
  <h2>Un point de départ pour ton PC</h2>
  <div class="profils">
    {#each profils as { o, n } (o.id)}
      <button type="button" class={['profil', { choisi: choisi === o.id }]} aria-pressed={choisi === o.id} disabled={!vram} onclick={() => Object.assign(g.valeurs, conseil(paquet, o, vram))}>
        <span class="tete"><strong>{o.nom}</strong>
          {#if enPlace === o.id}<Pastille ton="ok">En place</Pastille>{:else if vram && conseille === o.id}<Pastille ton="accent">Conseillé</Pastille>{/if}</span>
        <span>{o.phrase}</span>
        <small>{!vram ? 'Carte pas encore connue' : n ? `${n} réglage${n > 1 ? 's' : ''} à changer` : 'Tes réglages actuels'}</small>
      </button>
    {/each}
  </div>
  <p class="doux">{vram ? `Niveaux choisis par le Copilote d'après les ${vram < 1000 ? `${vram} Mo` : `${Math.round(vram / 1024)} Go`} de ta carte.` : 'Lance le jeu une fois : le Copilote choisira les niveaux d\'après la mémoire de ta carte.'} C'est un avis, pas une valeur du jeu : la vue Mesures te dira ce qu'il donne chez toi. VSync et les affaires de goût ne changent pas.</p>
</section>

<div class="colonnes">
  <section class="c-plaque large">
    <h2>Niveaux</h2>
    <ul>
      {#each niveaux as r (r.id)}
        <li class={{ change: r.id in modifs }}>
          <div><span class="nom">{r.nom}</span> <span class="jeu">{r.nom_jeu}</span><small>{r.effet} Pèse sur : {r.charge.map((c) => CHARGES[c]).join(', ')}.</small></div>
          <div class="liste-choix"><ListeDeroulante nom={r.nom} choix={choix(r)} bind:value={() => String(g.valeurs[r.id]), (v) => (g.valeurs[r.id] = Number(v))} />
            {#if r.id in modifs}<small>avant : {nomNiveau(paquet, r, g.enPlace[r.id])}</small>{/if}</div>
        </li>
      {/each}
    </ul>
  </section>
  <section class="c-plaque">
    <h2>Cadence et goûts</h2>
    {#each bascules as r (r.id)}
      <label class={{ change: r.id in modifs }}>
        <input type="checkbox" checked={g.valeurs[r.id] === 1} onchange={(e) => (g.valeurs[r.id] = e.currentTarget.checked ? 1 : 0)} />
        <span><span class="nom">{r.nom}</span><small>{r.effet}</small></span>
      </label>
    {/each}
    <p class="doux">L'agrandissement de l'image (« Upscaling », DLSS) et le mode de fenêtre se règlent dans le jeu : le sens de leurs valeurs n'est pas établi, l'app n'y touche pas.</p>
  </section>
</div>

<!-- La barre ne suit l'écran que s'il y a des changements à enregistrer : sinon elle reste au bout de la page,
     sans couvrir les réglages qu'on lit. -->
<div class={['pied', { attente: nModifs > 0 }]}>
  <span>{nModifs ? `${nModifs} changement${nModifs > 1 ? 's' : ''} en attente` : 'Rien à enregistrer'}</span>
  {#if g.vue?.peutRevenir}<button type="button" disabled={g.occupe || g.vue.jeuOuvert} onclick={() => g.revenir()}>Remettre mes réglages d'avant</button>{/if}
  <button type="button" disabled={!nModifs || g.occupe} onclick={() => (g.valeurs = { ...g.enPlace })}>Annuler</button>
  <button type="button" class="principal" disabled={!nModifs || g.occupe || g.vue?.jeuOuvert} onclick={() => g.enregistrer(modifs)}>Enregistrer dans le jeu</button>
</div>

<style>
  .depuis { display: flex; flex-wrap: wrap; align-items: center; gap: var(--e-3); }
  .depuis span { flex: 1 1 320px; }
  h2 { font-size: var(--t-fort); margin: 0 0 var(--e-3); }
  .doux { color: var(--c-texte-doux); font-size: var(--t-petit); max-width: 110ch; margin: var(--e-3) 0 0; }
  small { display: block; color: var(--c-texte-discret); font-size: var(--t-legende); }
  .profils { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: var(--e-4); }
  .profil { display: grid; gap: 6px; justify-items: start; align-content: start; text-align: left; height: auto; padding: var(--e-4) var(--e-5); border-radius: var(--r-grand); background: var(--plaque); white-space: normal; font-weight: 400; color: var(--c-texte-doux); }
  .profil.choisi { box-shadow: inset 0 0 0 1px var(--c-accent); }
  .tete { display: flex; justify-content: space-between; align-items: center; width: 100%; min-height: 24px; }
  .tete strong { font-size: var(--t-fort); color: var(--c-texte-fort); font-weight: 600; }
  .colonnes { display: grid; grid-template-columns: minmax(0, 2fr) minmax(300px, 1fr); gap: var(--e-4); align-items: start; }
  @media (max-width: 1180px) { .colonnes { grid-template-columns: minmax(0, 1fr); } }
  .c-plaque { padding: var(--e-4) var(--e-5); }
  ul { list-style: none; margin: 0; padding: 0; }
  li { display: flex; align-items: center; gap: var(--e-4); padding: var(--e-2) 0; min-height: 56px; border-bottom: 1px solid var(--c-trait); }
  li:last-child { border-bottom: 0; }
  li > div:first-child { flex: 1; min-width: 0; }
  .nom { color: var(--c-texte-fort); }
  .change .nom { color: var(--c-accent); }
  .jeu { margin-left: var(--e-2); color: var(--c-texte-doux); font-size: var(--t-legende); }
  .liste-choix { flex: 0 0 190px; }
  .liste-choix small { margin-top: 4px; }
  label { display: flex; gap: var(--e-3); padding: var(--e-3) 0; cursor: pointer; border-bottom: 1px solid var(--c-trait); }
  label input { flex: none; margin-top: 3px; }
  .pied { display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: var(--e-3); padding: var(--e-3) var(--e-5); border-radius: var(--r-grand); background: var(--plaque); box-shadow: inset 0 0 0 1px var(--c-trait); }
  .pied.attente { position: sticky; bottom: calc(var(--e-3) - var(--page-bas)); z-index: 5; background: var(--c-opaque); box-shadow: inset 0 0 0 1px rgba(var(--rvb-accent), 0.45), 0 12px 40px rgb(0 0 0 / 45%); }
  .pied.attente span { color: var(--c-accent-texte); font-weight: 600; }
  .pied span { margin-right: auto; color: var(--c-texte-doux); }
</style>
