<script lang="ts">
  // Le cadran de l'écran À pied : les vitaux en anneaux, le pouls au centre, l'environnement dessous.
  import { Cadran, Pastille, type ArcCadran, type Ton } from '@copilote/ui';
  import { etat } from '../lib/etat.svelte';

  const p = $derived(etat.pied);
  const lignes = $derived(
    p
      ? ([
          ['Santé', p.sante],
          ['Oxygène', p.oxygene],
          ['Faim', p.faim],
          ['Soif', p.soif],
        ] as const).filter(([, v]) => v != null) as unknown as [string, number][]
      : [],
  );
  const ton = (x: number): Ton => (x < 0.25 ? 'danger' : x < 0.5 ? 'accent' : 'ok');
  const arcs = $derived<ArcCadran[]>(lignes.map(([nom, v], i) => ({ de: -150, a: 150, part: v, ton: ton(v), rayon: 93 - i * 9, epaisseur: 5, nom })));
  const IVRESSE = ['', 'Éméché', 'Ivre', 'Overdose'];
</script>

<div class="bloc">
  <Cadran nom="Vitaux" {arcs} couronne={56} cle={p ? 'vitaux' : ''}>
    {#if p}
      <span class="doux">Pouls</span>
      <span class="chiffre">{p.poulsBpm}</span>
      <span class="doux">battements par minute</span>
      <div class="pastilles">
        <Pastille ton={p.respirable ? 'ok' : 'accent'}>{p.respirable ? 'Air respirable' : 'Casque obligatoire'}</Pastille>
        {#if p.radiation >= 1}<Pastille ton="danger">Radiations {p.radiation}</Pastille>{/if}
        {#if p.intoxication > 0}<Pastille ton="danger">{IVRESSE[p.intoxication] ?? 'Intoxiqué'}</Pastille>{/if}
      </div>
    {:else}
      <span class="titre">Vitaux</span>
      <span class="doux large">Santé, oxygène, faim et soif s'affichent ici quand le jeu est relié.</span>
    {/if}
  </Cadran>
  {#if p}
    <ul class="legende">
      {#each lignes as [nom, v], i (nom)}
        <li class={ton(v)} style:--rang={i}><i aria-hidden="true"></i>{nom} <b>{Math.round(v * 100)} %</b></li>
      {/each}
    </ul>
    <div class="infos">
      {#if p.temperatureC != null}<span>Corps <b>{p.temperatureC} °C</b></span>{/if}
      <span>Dehors <b>{p.exterieurC} °C</b></span>
      <span>Gravité <b>{p.graviteG} G</b></span>
    </div>
  {/if}
</div>

<style>
  .bloc { display: flex; flex-direction: column; align-items: center; gap: var(--e-3); }
  .chiffre { font-stretch: var(--etroit); font-weight: 700; font-size: 18cqi; line-height: 0.9; letter-spacing: -0.02em; font-variant-numeric: tabular-nums; color: var(--c-texte-fort); }
  .titre { font-family: var(--police-titre); font-stretch: var(--etroit); font-weight: 700; font-size: 10cqi; line-height: 1; color: var(--c-texte-fort); }
  .doux { color: var(--c-texte-doux); }
  .doux.large { max-width: 56%; }
  .pastilles { display: flex; flex-wrap: wrap; justify-content: center; gap: var(--e-2); margin-top: var(--e-3); max-width: 50%; }
  .legende { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; justify-content: center; gap: var(--e-2) var(--e-4); color: var(--c-texte-doux); }
  .legende li { display: inline-flex; align-items: center; gap: 7px; }
  .legende i { width: 14px; height: 5px; border-radius: 3px; background: var(--c-ok); }
  .legende .accent i { background: var(--c-accent); }
  .legende .danger i { background: var(--c-danger); }
  .legende b, .infos b { color: var(--c-texte-fort); font-weight: 600; font-variant-numeric: tabular-nums; }
  .infos { display: flex; flex-wrap: wrap; justify-content: center; gap: 4px var(--e-4); color: var(--c-texte-doux); font-size: var(--t-petit); }
</style>
