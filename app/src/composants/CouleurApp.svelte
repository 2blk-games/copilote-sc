<script lang="ts">
  // Paramètres › Réglages : la couleur d'accent de l'app, d'origine, selon le vaisseau, ou fixe (ADR 0039).
  import { accent } from '../lib/couleurs.svelte';
  import { GLACIER, MARQUES } from '../lib/couleurs';
  import { enregistrer, reglages } from '../lib/reglages.svelte';

  function choisir(couleur: string) { reglages.couleur = couleur; enregistrer(); }
  const suit = $derived(reglages.couleur === 'vaisseau');
  const phrase = $derived(
    suit ? (accent.code ? `En ce moment : ${MARQUES[accent.code].nom}.` : 'Bleu glacier tant que tu n\'es pas aux commandes d\'un vaisseau.')
    : reglages.couleur in MARQUES ? `${MARQUES[reglages.couleur].nom}, quel que soit ton vaisseau.` : 'Bleu glacier, la couleur d\'origine.');
</script>

<section>
  <h2>Couleur de l'app</h2>
  <label class="case"><input type="checkbox" checked={suit} onchange={(e) => choisir(e.currentTarget.checked ? 'vaisseau' : 'glacier')} /> Suivre la marque du vaisseau où je monte</label>
  <p class="doux" role="status">{phrase}</p>
  <div class="teintes" role="group" aria-label="Garder toujours la même couleur">
    <button type="button" class="petit" aria-pressed={reglages.couleur === 'glacier'} onclick={() => choisir('glacier')}><i style:background={GLACIER}></i>Glacier</button>
    {#each Object.entries(MARQUES) as [code, m] (code)}
      <button type="button" class="petit" aria-pressed={reglages.couleur === code} onclick={() => choisir(code)}><i style:background={m.teinte}></i>{m.nom}</button>
    {/each}
  </div>
  <p class="doux">Clique une couleur pour la garder tout le temps. Le HUD, les panneaux détachés et le téléphone suivent. Le vert, l'ambre et le rouge ne changent jamais : ils disent un état.</p>
</section>

<style>
  section { background: var(--plaque); box-shadow: var(--ombre-plaque); border-radius: var(--r-grand); padding: var(--e-4) var(--e-5); margin-bottom: var(--e-4); }
  h2 { font-size: var(--t-fort); margin: 0 0 var(--e-2); }
  .case { display: flex; align-items: center; gap: var(--e-3); min-height: var(--cible); cursor: pointer; }
  .doux { margin: 0; color: var(--c-texte-doux); }
  .teintes { display: flex; flex-wrap: wrap; gap: 8px; margin: var(--e-3) 0; }
  .teintes button { display: inline-flex; align-items: center; gap: 8px; }
  .teintes button[aria-pressed='true'] { box-shadow: inset 0 0 0 1.5px var(--c-accent); }
  i { width: 14px; height: 14px; border-radius: 50%; }
</style>
