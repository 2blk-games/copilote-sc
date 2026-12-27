<script lang="ts">
  // En minage : la roche se casse ou non, et à quel réglage. Le calcul vient du PC, qui connaît
  // l'équipement et lit le panneau de scan à l'écran.
  import { formatDistance, formatNombre } from '@copilote/ui';
  import { etat } from '../../lib/etat.svelte';
  import { vehiculeMuet } from '../../lib/vehicule-sol';
  import AuVolant from '../AuVolant.svelte';
  import { carnet } from '../liaison.svelte';

  const r = $derived(carnet.roche);
  const vide = $derived(!r || r.verdict === 'vide');
  const ton = $derived(!r ? '' : ({ vide: '', cassable: 'ok', juste: 'attention', trop_fort: 'attention', a_plusieurs: 'attention', impossible: 'danger' } as const)[r.verdict]);
  const pc = (x: number) => Math.round(x * 100);
  const fois = (x: number) => (x > 9 ? 'plus de 9 fois' : `${x.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} fois`);
  const vol = $derived(etat.vol);
  // Au ROC, le calculateur des lasers de vaisseau ne sert à rien : les gemmes de l'astre prennent sa place.
  const g = $derived(carnet.recolte);
</script>

{#if etat.vehiculeSol?.minage}
<div class={['t-vue', 'roc', { muet: vehiculeMuet(etat) }]}>
  <section class="t-bloc gemmes">
    <h2 class="t-titre">À ramasser ici{#if g}<em>{g.astre}</em>{/if}</h2>
    {#if g}
      <ul>
        {#each g.gemmes as x (x.nom)}
          <li><span>{x.nom}<small>{Math.round(x.part * 100)} % ici{x.ou ? `, à vendre à ${x.ou}` : ''}</small></span><b>{x.prix != null ? formatNombre(x.prix) : '?'}<small>aUEC par SCU</small></b></li>
        {/each}
      </ul>
    {:else}
      <p>Les gemmes de ta planète ou de ta lune s'affichent ici dès que le PC sait où tu es.</p>
    {/if}
  </section>
  <AuVolant />
</div>
{:else}
<div class="t-vue minage">
  <section class={['t-bloc', 'verdict', ton]} aria-live="polite">
    {#if vide}
      <h2>Vise une roche</h2>
      <p>{r?.lectureAuto ? 'Le PC lit le panneau de scan quand l\'écran Minage du Copilote est ouvert. Le verdict s\'affiche ici.' : 'Sur le PC, ouvre l\'écran Minage et active la lecture automatique du scan, ou tape la masse et la résistance.'}</p>
    {:else if r}
      <h2>{r.titre}</h2>
      {#if r.gaz != null}
        {#if r.gaz > 1}<p class="besoin">Il faudrait <b>{fois(r.gaz)}</b> ta puissance</p>
        {:else}
          <p class="gaz">{pc(r.gaz)}<span class="t-unite">% de puissance</span></p>
          <div class={['c-barre', ton]} style:--p={pc(r.gaz)}><i></i></div>
        {/if}
      {/if}
      {#if r.conseil}<p>{r.conseil}</p>{/if}
    {/if}
  </section>
  <section class="t-bloc roche">
    <h2 class="t-titre">Roche</h2>
    <dl>
      <div><dt>Masse</dt><dd>{vide ? '—' : formatNombre(r!.masse)}<span class="t-unite">kg</span></dd></div>
      <div><dt>Résistance</dt><dd>{vide ? '—' : formatNombre(r!.resistance)}<span class="t-unite">%</span></dd></div>
      {#if !vide && r!.instabilite}<div><dt>Instabilité</dt><dd>{formatNombre(r!.instabilite)}</dd></div>{/if}
      {#if vol}<div><dt>Sol à</dt><dd>{vol.altitudeRadarM != null ? formatDistance(vol.altitudeRadarM) : '—'}</dd></div>{/if}
      {#if (r?.lasers.length ?? 0) < 2 && etat.vaisseau?.coque != null}<div><dt>Coque</dt><dd>{pc(etat.vaisseau.coque)}<span class="t-unite">%</span></dd></div>{/if}
    </dl>
  </section>
  {#if r && r.lasers.length > 1}
    <section class="t-bloc lasers">
      <h2 class="t-titre">Lasers · {r.vaisseau}</h2>
      <ul>
        {#each r.lasers as l, i (i)}<li class={{ eteint: !l.choisi }}><span>{l.nom}</span><b>{l.gaz > 9 ? 'trop faible' : `${pc(l.gaz)} %`}</b></li>{/each}
      </ul>
    </section>
  {/if}
</div>
{/if}

<style>
  .minage { grid-template-rows: minmax(0, 1.2fr) minmax(0, 1fr); grid-auto-rows: auto; }
  p { margin: 0; }
  .verdict { display: flex; flex-direction: column; justify-content: center; gap: 0.9rem; font-size: 1.2rem; line-height: 1.3; color: var(--c-texte); --ton: var(--c-texte-fort); }
  .verdict.ok { --ton: var(--c-ok); box-shadow: var(--ombre-plaque), inset 0 0 0 1.5px var(--c-ok); }
  .verdict.attention { --ton: var(--c-attention); box-shadow: var(--ombre-plaque), inset 0 0 0 1.5px var(--c-attention); }
  .verdict.danger { --ton: var(--c-danger); box-shadow: var(--ombre-plaque), inset 0 0 0 1.5px var(--c-danger); }
  .verdict h2 { margin: 0; font-size: 2.6rem; font-stretch: 86%; line-height: 1; color: var(--ton); text-wrap: balance; }
  .gaz { font-size: 4.6rem; font-stretch: 84%; font-weight: 600; line-height: 0.95; font-variant-numeric: tabular-nums; color: var(--c-texte-fort); white-space: nowrap; }
  .gaz .t-unite { font-size: 1.2rem; }
  .besoin { font-size: 1.5rem; }
  .besoin b { color: var(--c-texte-fort); }
  .roche { display: flex; flex-direction: column; }
  dl { flex: 1; margin: 0.4rem 0 0; display: flex; flex-direction: column; justify-content: space-around; gap: 0.3rem; }
  dl div { display: flex; align-items: baseline; justify-content: space-between; gap: 0.8rem; }
  dt { font-size: 1.1rem; color: var(--c-texte-doux); }
  dd { margin: 0; font-size: 1.9rem; font-stretch: 86%; font-weight: 600; line-height: 1.05; font-variant-numeric: tabular-nums; color: var(--c-texte-fort); white-space: nowrap; }
  ul { list-style: none; margin: 0.4rem 0 0; padding: 0; display: grid; gap: 0.4rem; }
  li { display: flex; justify-content: space-between; gap: 0.8rem; font-size: 1.15rem; }
  li b { color: var(--c-texte-fort); font-variant-numeric: tabular-nums; white-space: nowrap; }
  .gemmes { display: flex; flex-direction: column; overflow: hidden; }
  .gemmes ul { flex: 1; align-content: space-evenly; }
  .gemmes li { align-items: center; font-size: 1.5rem; }
  .gemmes small { display: block; font-size: 0.95rem; font-weight: 400; color: var(--c-texte-doux); }
  .gemmes li b { text-align: right; }
  em { margin-left: 0.7rem; font-style: normal; color: var(--c-accent); }
  .eteint { opacity: 0.55; }
  .roc.muet { grid-template-rows: minmax(0, 1.3fr) auto minmax(0, 1fr); }
  @media (orientation: landscape) {
    .roc.muet { grid-template: auto minmax(0, 1fr) / minmax(0, 1.3fr) minmax(0, 1fr); }
    .roc .gemmes { grid-row: 1 / -1; }
    .minage { grid-template: minmax(0, 1fr) auto / minmax(0, 1.4fr) minmax(0, 1fr); }
    .verdict { grid-row: 1 / -1; }
    .roche:last-child { grid-row: 1 / -1; }
  }
</style>
