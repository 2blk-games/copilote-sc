<script lang="ts">
  // Coque, boucliers face par face, systèmes allumés, mode maître.
  import { Tuile, Jauge, Pastille } from '@copilote/ui';
  import { etat } from '../lib/etat.svelte';

  const v = $derived(etat.vaisseau);
  const NOMS_FACES = ['Avant', 'Arrière', 'Gauche', 'Droite'];
  const SYSTEMES = [
    ['centrales', 'Centrales'], ['moteurs', 'Moteurs'], ['armes', 'Armes'], ['refroidissement', 'Refroidissement'],
    ['generateursBoucliers', 'Boucliers'], ['capteurs', 'Capteurs'], ['supportVie', 'Support de vie'], ['gravite', 'Gravité'],
  ] as const;
  const ton = (x: number) => (x < 0.3 ? 'danger' : x < 0.7 ? 'accent' : 'ok');
  const mode = { nav: 'Navigation', scm: 'Combat', furtif: 'Furtif' } as const;
</script>

<Tuile etiquette="Vaisseau">
  {#if v}
    <div class="tete">
      <strong>{v.nom}</strong>
      {#if v.modeMaitre}<Pastille ton="info">{mode[v.modeMaitre]}</Pastille>{/if}
    </div>
    <div class="jauges">
      {#if v.coque != null}
        <span>Coque</span><Jauge part={v.coque} nom="Coque" ton={ton(v.coque)} /><b>{Math.round(v.coque * 100)} %</b>
      {/if}
      {#if v.boucliers}
        {#each v.boucliers.faces as f, i (i)}
          <span>{v.boucliers.faces.length === 1 ? 'Bouclier' : 'Bouclier ' + NOMS_FACES[i].toLowerCase()}</span><Jauge part={f} nom={'Bouclier ' + NOMS_FACES[i]} ton={ton(f)} /><b>{Math.round(f * 100)} %</b>
        {/each}
      {/if}
    </div>
    {#if v.energie}
      <ul class="systemes" aria-label="Systèmes">
        {#each SYSTEMES as [cle, nom] (cle)}
          <li class={{ eteint: !v.energie[cle] }}>{nom}{#if !v.energie[cle]}<span class="hors"> éteint</span>{/if}</li>
        {/each}
      </ul>
    {/if}
  {:else}
    <span class="doux">Aucun vaisseau pour l'instant.</span>
  {/if}
</Tuile>

<style>
  .tete { display: flex; align-items: center; justify-content: space-between; gap: var(--e-3); margin-bottom: var(--e-2); }
  .tete strong { font-family: var(--police-titre); font-stretch: var(--etroit); font-size: var(--t-fort); font-weight: 650; line-height: 1.1; color: var(--c-texte-fort); }
  .doux { color: var(--c-texte-discret); }
  .jauges { display: grid; grid-template-columns: auto 1fr 3.2em; align-items: center; gap: 8px var(--e-3); font-size: var(--t-petit); color: var(--c-texte-doux); }
  .jauges b { text-align: right; font-weight: 550; font-variant-numeric: tabular-nums; color: var(--c-texte); }
  .systemes { list-style: none; margin: var(--e-3) 0 0; padding: 0; display: flex; flex-wrap: wrap; gap: 6px; }
  .systemes li { display: inline-flex; align-items: center; gap: 6px; padding: 3px 10px 3px 8px; border-radius: var(--r-pilule); background: rgba(241, 232, 216, 0.06); font-size: var(--t-legende); color: var(--c-texte); }
  .systemes li::before { content: ''; width: 7px; height: 7px; border-radius: 50%; background: var(--c-ok); }
  .systemes li.eteint { color: var(--c-texte-discret); background: none; box-shadow: inset 0 0 0 1px var(--c-trait); }
  .systemes li.eteint::before { background: none; box-shadow: inset 0 0 0 1.5px var(--c-texte-discret); }
</style>
