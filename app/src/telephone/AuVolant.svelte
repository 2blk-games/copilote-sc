<script lang="ts">
  // Au volant d'un véhicule que le jeu ne transmet pas : son nom, ce qui manque, et ce que l'on sait de toi.
  import { reserveAir, resteCourt, resteJauge } from '@copilote/domaine';
  import { etat } from '../lib/etat.svelte';
  import { vehiculeMuet } from '../lib/vehicule-sol';

  const v = $derived(vehiculeMuet(etat));
  const p = $derived(etat.pied);
  const air = $derived(reserveAir(etat.autonomie));
  const oxygene = $derived(resteJauge(etat.autonomie, 'oxygene'));
  const bas = (x: number | null | undefined) => (x != null && x < 0.25 ? 'c-ton-danger' : x != null && x < 0.5 ? 'c-ton-attention' : '');
  const pc = (x: number) => `${Math.round(x * 100)} %`;
</script>

{#if v}
  <section class="t-bloc engin">
    <h2 class="t-titre">Au volant</h2>
    <p class="t-grand">{v.nom}</p>
    <p class="legende">Vitesse, carburant et coque : non transmis par le jeu.</p>
  </section>
  <section class="t-bloc toi" aria-label="Toi">
    <dl>
      {#if p?.sante != null}<div><dt>Santé</dt><dd class={bas(p.sante)}>{pc(p.sante)}</dd></div>{/if}
      {#if p?.oxygene != null}<div><dt>Oxygène</dt><dd class={bas(p.oxygene)}>{#if oxygene}<small>{resteCourt(oxygene)}</small>{/if}{pc(p.oxygene)}</dd></div>{/if}
      {#if air}<div><dt>{air.nom}</dt><dd class={air.bas ? 'c-ton-danger' : ''}>{resteCourt(air.valeur)}</dd></div>
      {:else if p}<div><dt>Air</dt><dd class={p.respirable ? 'c-ton-ok' : 'c-ton-attention'}>{p.respirable ? 'Respirable' : 'Casque'}</dd></div>{/if}
      {#if p}<div><dt>Dehors</dt><dd>{String(Math.round(p.exterieurC)).replace('-', '−')} °C</dd></div>{/if}
    </dl>
  </section>
{/if}

<style>
  p { margin: 0; }
  .engin { display: flex; flex-direction: column; justify-content: center; gap: 0.5rem; }
  .engin .t-grand { white-space: normal; text-wrap: balance; }
  .legende { font-size: 1.05rem; color: var(--c-texte-doux); }
  .toi { display: flex; overflow: hidden; }
  dl { flex: 1; margin: 0; display: flex; flex-direction: column; justify-content: space-around; gap: 0.3rem; min-width: 0; }
  dl div { display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; }
  dt { font-size: 1.1rem; color: var(--c-texte-doux); }
  small { margin-right: 0.5rem; font-size: 1rem; font-weight: 400; color: var(--c-texte-doux); }
  dd { margin: 0; font-size: 1.3rem; font-stretch: 86%; font-weight: 600; line-height: 1.1; font-variant-numeric: tabular-nums; text-align: right; white-space: nowrap; }
  dd:not([class*='c-ton']) { color: var(--c-texte-fort); }
</style>
