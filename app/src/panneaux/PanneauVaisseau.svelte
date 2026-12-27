<script lang="ts">
  // Coque, boucliers face par face, systèmes allumés, mode maître.
  import { Tuile, Icone, Jauge, Pastille } from '@copilote/ui';
  import { etat } from '../lib/etat.svelte';
  import { NON_TRANSMIS, vehiculeMuet } from '../lib/vehicule-sol';

  // `court` : sur l'écran Vol, les boucliers sont déjà autour de l'hologramme.
  let { court = false }: { court?: boolean } = $props();

  const v = $derived(etat.vaisseau);
  const muet = $derived(vehiculeMuet(etat));
  const NOMS_FACES = ['Avant', 'Arrière', 'Gauche', 'Droite'];
  const SYSTEMES = [
    ['centrales', 'Centrales'], ['moteurs', 'Moteurs'], ['armes', 'Armes'], ['refroidissement', 'Refroidissement'],
    ['generateursBoucliers', 'Boucliers'], ['capteurs', 'Capteurs'], ['supportVie', 'Support de vie'], ['gravite', 'Gravité'],
  ] as const;
  const ton = (x: number) => (x < 0.3 ? 'danger' : x < 0.7 ? 'attention' : 'ok');
  const mode = { nav: 'Navigation', scm: 'Combat', furtif: 'Furtif' } as const;
</script>

<Tuile etiquette={court ? 'Systèmes du vaisseau' : 'Vaisseau'} icone="vaisseau" note={!court && v?.constructeur ? v.constructeur : null}>
  {#if v}
    {#if !court}
      <div class="tete">
        <strong>{v.nom}</strong>
        {#if v.modeMaitre}<Pastille ton="info">{mode[v.modeMaitre]}</Pastille>{/if}
      </div>
    {/if}
    <div class={{ jauges: true, cache: court }}>
      {#if v.coque != null}
        <span>Coque</span><Jauge part={v.coque} nom="Coque" ton={ton(v.coque)} /><b>{Math.round(v.coque * 100)} %</b>
      {/if}
      {#if v.boucliers && !court}
        {#each v.boucliers.faces as f, i (i)}
          <span>{v.boucliers.faces.length === 1 ? 'Bouclier' : 'Bouclier ' + NOMS_FACES[i].toLowerCase()}</span><Jauge part={f} nom={'Bouclier ' + NOMS_FACES[i]} ton={ton(f)} /><b>{Math.round(f * 100)} %</b>
        {/each}
      {/if}
    </div>
    {#if v.portes}
      <div class="portes">
        <span class={{ lampe: true, alerte: v.portes.ouvertes }}><i aria-hidden="true"></i>{v.portes.ouvertes ? 'Portes ouvertes' : 'Portes fermées'}</span>
        <span class={{ lampe: true, alerte: !v.portes.verrouillees }}><i aria-hidden="true"></i>{v.portes.verrouillees ? 'Verrouillées' : 'Non verrouillées'}</span>
        <span class={{ lampe: true, eteinte: !v.lumieres }}><i aria-hidden="true"></i>{v.lumieres ? 'Phares allumés' : 'Phares éteints'}</span>
      </div>
    {/if}
    {#if v.energie}
      {#if !court}<h3>Systèmes sous tension</h3>{/if}
      <ul class="systemes">
        {#each SYSTEMES as [cle, nom] (cle)}
          <li class={{ eteint: !v.energie[cle] }}><i aria-hidden="true"></i>{nom}<span class="etat">{v.energie[cle] ? '' : 'éteint'}</span></li>
        {/each}
      </ul>
    {/if}
  {:else}
    <div class="vide"><Icone nom="vaisseau" taille={34} /><b>{muet?.nom ?? 'Aucun vaisseau'}</b>{#if muet?.role}<span>{muet.role}</span>{/if}<span>{muet ? NON_TRANSMIS : "Monte à bord : sa coque, ses boucliers et ses systèmes s'affichent ici."}</span></div>
  {/if}
</Tuile>

<style>
  .tete { display: flex; align-items: center; justify-content: space-between; gap: var(--e-3); margin-bottom: var(--e-2); }
  .tete strong { font-stretch: var(--etroit); font-size: 1.625rem; font-weight: 600; line-height: 1.1; color: var(--c-texte-fort); }
  .vide { flex: 1; min-height: 180px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: var(--e-2); text-align: center; font-size: var(--t-petit); color: var(--c-texte-doux); }
  .vide :global(svg) { color: var(--c-accent); opacity: 0.8; }
  .vide b { font-size: var(--t-fort); font-stretch: var(--etroit); font-weight: 600; color: var(--c-texte-fort); }
  .vide span { max-width: 40ch; }
  .jauges { flex: 1 1 auto; align-content: space-evenly; display: grid; grid-template-columns: auto 1fr 3.2em; align-items: center; gap: 8px var(--e-3); font-size: var(--t-petit); color: var(--c-texte-doux); }
  .jauges b { text-align: right; font-weight: 550; font-variant-numeric: tabular-nums; color: var(--c-texte); }
  h3 { margin: var(--e-3) 0 var(--e-2); padding-top: var(--e-3); border-top: 1px solid var(--c-trait); font: inherit; font-size: var(--t-legende); color: var(--c-texte-doux); }
  /* Le tableau électrique : une case par système, sa lampe allumée ou éteinte. */
  .systemes { flex: 1 1 auto; grid-auto-rows: minmax(min-content, 1fr); list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: 1fr 1fr; gap: 4px 6px; }
  .systemes li { display: flex; align-items: center; gap: 8px; padding: 6px 10px; border-radius: var(--r-petit); background: var(--c-creux); font-size: var(--t-legende); line-height: 1.2; color: var(--c-texte-fort); min-width: 0; }
  .systemes i { flex: none; width: 7px; height: 7px; border-radius: 50%; background: var(--c-ok); }
  .systemes .etat { margin-left: auto; color: var(--c-texte-discret); font-size: 0.75rem; white-space: nowrap; }
  .systemes li.eteint { color: var(--c-texte-doux); background: none; box-shadow: inset 0 0 0 1px var(--c-trait); }
  .systemes li.eteint i { background: none; box-shadow: inset 0 0 0 1.5px var(--c-attention); }
  .systemes li.eteint .etat { color: var(--c-attention-texte); }
  .portes { display: flex; flex-wrap: wrap; gap: 6px; margin: var(--e-2) 0; }
  .jauges.cache { display: none; }
  .lampe { display: inline-flex; align-items: center; gap: 7px; padding: 4px 10px; border-radius: var(--r-petit); box-shadow: inset 0 0 0 1px var(--c-trait); color: var(--c-texte); font-size: var(--t-mini); }
  .lampe i { width: 7px; height: 7px; border-radius: 50%; background: var(--c-ok); }
  .lampe.alerte { box-shadow: inset 0 0 0 1px var(--c-attention); background: var(--c-attention-fond); color: var(--c-attention-texte); }
  .lampe.alerte i { background: var(--c-attention); }
  .lampe.eteinte { color: var(--c-texte-discret); }
  .lampe.eteinte i { background: none; box-shadow: inset 0 0 0 1.5px currentColor; }
</style>
