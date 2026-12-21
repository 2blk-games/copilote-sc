<script lang="ts">
  // Coque, boucliers face par face, systèmes allumés, mode maître.
  import { Tuile, Valeur, Pastille } from '@copilote/ui';
  import { etat } from '../lib/etat.svelte';

  const v = $derived(etat.vaisseau);
  const NOMS_FACES = ['Avant', 'Arrière', 'Gauche', 'Droite'];
  const SYSTEMES = [
    ['centrales', 'Centrales'], ['moteurs', 'Moteurs'], ['armes', 'Armes'], ['refroidissement', 'Refroid.'],
    ['generateursBoucliers', 'Boucliers'], ['capteurs', 'Capteurs'], ['supportVie', 'Vie'], ['gravite', 'Gravité'],
  ] as const;
  const ton = (x: number) => (x < 0.3 ? 'danger' : x < 0.7 ? 'accent' : 'ok');
  const mode = { nav: 'NAV', scm: 'SCM', furtif: 'Furtif' } as const;
</script>

<Tuile etiquette="Vaisseau">
  {#if v}
    <div class="tete">
      <strong>{v.nom}</strong>
      {#if v.modeMaitre}<Pastille ton="info">{mode[v.modeMaitre]}</Pastille>{/if}
    </div>
    {#if v.coque != null}
      <div><Valeur valeur={Math.round(v.coque * 100) + ' %'} taille="moyen" ton={ton(v.coque)} /> <span class="doux">coque</span></div>
    {/if}
    {#if v.boucliers}
      <div class="faces" aria-label="Boucliers par face">
        {#each v.boucliers.faces as f, i (i)}
          <div class="face {ton(f)}"><span>{v.boucliers.faces.length === 4 ? NOMS_FACES[i] : v.boucliers.faces.length === 2 ? NOMS_FACES[i] : 'Bulle'}</span><strong>{Math.round(f * 100)} %</strong></div>
        {/each}
      </div>
    {/if}
    {#if v.energie}
      <div class="systemes">
        {#each SYSTEMES as [cle, nom] (cle)}
          <span class={{ eteint: !v.energie[cle] }}>{nom}{v.energie[cle] ? '' : ' (off)'}</span>
        {/each}
      </div>
    {/if}
  {:else}
    <span class="doux">Aucun vaisseau.</span>
  {/if}
</Tuile>

<style>
  .tete { display: flex; align-items: center; gap: var(--e-3); font-size: var(--t-fort); }
  .doux { color: var(--c-texte-discret); }
  .faces { display: grid; grid-template-columns: repeat(auto-fit, minmax(90px, 1fr)); gap: var(--e-2); }
  .face { border: 1px solid var(--c-trait); border-radius: var(--r-moyen); padding: 6px 10px; display: flex; flex-direction: column; font-size: var(--t-petit); }
  .face strong { font-family: var(--police-chiffres); font-size: var(--t-fort); }
  .face.ok strong { color: var(--c-ok-texte); }
  .face.accent strong { color: var(--c-accent-texte); }
  .face.danger { border-color: var(--c-danger); }
  .face.danger strong { color: var(--c-danger-texte); }
  .systemes { display: flex; flex-wrap: wrap; gap: 4px 12px; font-size: var(--t-petit); color: var(--c-texte-doux); }
  .eteint { color: var(--c-texte-discret); text-decoration: line-through; }
</style>
