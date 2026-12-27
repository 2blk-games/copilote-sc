<script lang="ts">
  // À pied : quatre constantes en grand, puis le pouls et ce qu'il y a autour.
  import { Icone, type NomIcone } from '@copilote/ui';
  import { etat } from '../../lib/etat.svelte';
  import { reserveAir, resteCourt, resteJauge } from '@copilote/domaine';

  import { carnet } from '../liaison.svelte';

  const p = $derived(etat.pied);
  // Calculé par le PC, qui a les fiches des armures.
  const t = $derived(carnet.tenue);
  const air = $derived(reserveAir(etat.autonomie));
  const deg = (x: number) => String(Math.round(x)).replace('-', '−');
  const nombre = (x: number, d = 0) => x.toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d }).replace('-', '−');
  const ton = (x: number) => (x < 0.25 ? 'danger' : x < 0.5 ? 'attention' : 'ok');
  const constantes = $derived<{ nom: string; icone: NomIcone; part: number | null; reste?: string | null }[]>(p ? [
    { nom: 'Santé', icone: 'coeur', part: p.sante }, { nom: 'Oxygène', icone: 'oxygene', part: p.oxygene, reste: resteJauge(etat.autonomie, 'oxygene') },
    { nom: 'Faim', icone: 'faim', part: p.faim, reste: resteJauge(etat.autonomie, 'faim') }, { nom: 'Soif', icone: 'soif', part: p.soif, reste: resteJauge(etat.autonomie, 'soif') },
  ] : []);
</script>

{#if p}
  <div class="t-vue pied">
    {#each constantes as c (c.nom)}
      <section class={['t-bloc', 'constante', c.part != null && ton(c.part)]}>
        <h2 class="t-titre"><Icone nom={c.icone} taille={20} />{c.nom}</h2>
        <p class="t-geant">{#if c.part != null}{Math.round(c.part * 100)}<span class="t-unite">%</span>{:else}—{/if}{#if c.reste}<span class="reste">{resteCourt(c.reste)}</span>{/if}</p>
        <div class={['c-barre', c.part != null && ton(c.part)]} style:--p={Math.round((c.part ?? 0) * 100)}><i></i></div>
      </section>
    {/each}
    <section class="t-bloc autour">
      <div><span>Pouls</span><b>{p.poulsBpm > 0 ? `${Math.round(p.poulsBpm)} bpm` : '—'}</b></div>
      <div><span>Air</span><b class={p.respirable ? 'c-ton-ok' : 'c-ton-attention'}>{p.respirable ? 'Respirable' : 'Casque'}</b></div>
      {#if air}<div><span>{air.nom}</span><b class={air.bas ? 'c-ton-danger' : ''}>{resteCourt(air.valeur)}</b></div>{/if}
      <div><span>Dehors</span><b class={t?.alerte?.origine === 'mesure' && t.alerte.genre !== 'radiation' ? `c-ton-${t.alerte.ton}` : ''}>{nombre(p.exterieurC)} °C</b></div>
      {#if !t?.plage}<div><span>Gravité</span><b>{nombre(p.graviteG, 2)} G</b></div>{/if}
      {#if p.radiation >= 1}<div><span>Radiations</span><b class={t && t.alerte?.genre !== 'radiation' ? '' : 'c-ton-danger'}>{nombre(p.radiation)}</b></div>{/if}
      {#if t?.plage}<div><span>Tenue</span><b>{deg(t.plage.min)} à {deg(t.plage.max)} °C</b></div>{/if}
      {#if t?.arret}<div><span>Protection</span><b>{t.arret[0] === t.arret[1] ? '' : `${Math.round(t.arret[0] * 100)} à `}{Math.round(t.arret[1] * 100)} %</b></div>{/if}
    </section>
  </div>
{/if}

<style>
  .pied { grid-template: minmax(0, 1fr) minmax(0, 1fr) auto / minmax(0, 1fr) minmax(0, 1fr); }
  .constante { display: flex; flex-direction: column; justify-content: space-between; gap: 0.5rem; }
  .t-titre { display: flex; align-items: center; gap: 0.5rem; }
  p { margin: 0; }
  .reste { margin-left: 0.6rem; font-size: 1.05rem; font-stretch: 100%; font-weight: 400; letter-spacing: 0; color: var(--c-texte-doux); white-space: nowrap; }
  .attention .t-geant { color: var(--c-attention); }
  .danger .t-geant { color: var(--c-danger); }
  .autour { grid-column: 1 / -1; display: flex; flex-direction: column; justify-content: space-around; gap: 0.5rem; }
  .autour div { display: flex; align-items: baseline; justify-content: space-between; gap: 0.8rem; font-size: 1.1rem; color: var(--c-texte-doux); }
  .autour b { font-size: 1.4rem; font-stretch: 88%; font-weight: 600; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .autour b:not([class*='c-ton']) { color: var(--c-texte-fort); }
  @media (orientation: landscape) {
    .pied { grid-template: minmax(0, 1fr) minmax(0, 1fr) / minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1.05fr); }
    .autour { grid-row: 1 / 3; grid-column: 3; }
  }
</style>
