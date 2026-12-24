<script lang="ts">
  // « En soute » : ce que le joueur transporte en ce moment (ses achats lus dans le journal de l'app),
  // où le vendre au mieux, et de quoi compléter la soute sans grand détour. N'apparaît que chargé.
  import { Tuile, formatNombre } from '@copilote/ui';
  import { mergeLots, sellOptions, sellStops, topUps } from '@copilote/trading';
  import { trading, viderSoute } from '../lib/marche.svelte';
  import { age, court, ecartCourt } from './format';
  import Soute from './Soute.svelte';
  import { advise, boxText } from '@copilote/trading';
  import { chargerSoutes, soute } from '../lib/soute.svelte';
  chargerSoutes();

  // Les lots d'une même marchandise sont réunis : deux achats d'hydrogène se vendent au même endroit.
  /** `replie` : une route est en cours, l'encadré tient en une ligne tant qu'on ne l'ouvre pas. */
  let { replie = false }: { replie?: boolean } = $props();
  let ouvert = $state(false);
  const lots = $derived(mergeLots(trading.suivi.cargo));
  /** Où tout vendre en un seul arrêt : une soute mêlée se juge en entier. */
  const arrets = $derived(trading.donnees && lots.length > 1 ? sellStops(trading.suivi.cargo, trading.donnees, trading.reglages, trading.top / 1000, trading.hist) : []);
  const s = $derived(trading.reglages);
  const occupe = $derived(lots.reduce((a, l) => a + l.qty, 0));
  const libre = $derived(Math.max(0, s.cap - occupe));
  const ventes = $derived(trading.donnees ? lots.map((l) => ({ lot: l, ou: sellOptions(l, trading.donnees!, s, trading.top / 1000, trading.hist).slice(0, 3) })) : []);
  const destination = $derived(arrets[0]?.tv ?? ventes.find((v) => v.ou.length)?.ou[0].tv ?? null);
  const m = $derived(arrets[0] ?? null), v = $derived(ventes[0]?.ou[0] ?? null);
  const bruts = $derived(trading.donnees && libre >= 8 ? topUps(libre, destination, trading.donnees, s, trading.top / 1000) : []);
  /** Avec le plan de la soute, les caisses conseillées sont celles qui se rangent vraiment à côté du reste. */
  const complements = $derived(bruts.map((c) => {
    const e = soute.etat;
    if (!e) return { ...c, range: false };
    const r = advise(e.hold, c.q, soute.formes, c.sizes);
    return { ...c, range: true, q: r.loaded, gain: c.q > 0 ? (c.gain * r.loaded) / c.q : 0, parts: boxText(r.counts) };
  }).filter((c) => c.q >= 1));
</script>

{#if lots.length && replie && !ouvert}
  <section class="ligne c-plaque" aria-label="En soute">
    <span class="c-mot">En soute</span>
    <p>
      <b>{lots.map((l) => `${formatNombre(Math.round(l.qty))} SCU de ${l.name}`).join(', ')}</b>
      {#if m}<span class="sep"></span>tout vendre à {m.tv.nickname} : <b class="c-ton-{m.profit >= 0 ? 'ok' : 'danger'}">{ecartCourt(m.profit)}</b>{:else if v}<span class="sep"></span>meilleur acheteur {v.tv.nickname} : <b class="c-ton-{v.profit >= 0 ? 'ok' : 'danger'}">{ecartCourt(v.profit)}</b>{/if}
      {#if libre >= 8}<span class="sep"></span>{formatNombre(libre)} SCU de place{complements.length ? `, à compléter avec ${complements[0].name} (${complements[0].parts.join(', ')})` : ''}{/if}
    </p>
    <button type="button" class="petit" onclick={() => (ouvert = true)}>Détail</button>
  </section>
{:else if lots.length}
  <Tuile etiquette="En soute" icone="charge" ton="voix" note={`${formatNombre(occupe)} SCU sur ${formatNombre(s.cap)}`}>
    {#snippet outils()}{#if replie}<button type="button" class="petit" onclick={() => (ouvert = false)}>Replier</button>{/if}<button type="button" class="petit" onclick={viderSoute} title="À utiliser si la cargaison est perdue ou vendue sans que l'app l'ait vu">Ma soute est vide</button>{/snippet}
    {#if arrets.length}
      <div class="arrets">
        <span class="c-mot">Tout vendre en un arrêt</span>
        <ul>
          {#each arrets as a, i (a.tv.id)}
            <li class={{ meilleur: i === 0 }}>
              <span class="nom">{a.tv.nickname}</span>
              <span class="gain c-ton-{a.profit >= 0 ? 'ok' : 'danger'}">{ecartCourt(a.profit)}</span>
              <span class="c-legende">{Math.round(a.min)} min, {a.rest.length ? `prend ${formatNombre(Math.round(a.q))} SCU sur ${formatNombre(Math.round(a.total))} (pas ${a.rest.join(', ')})` : 'prend toute la soute'}</span>
            </li>
          {/each}
        </ul>
      </div>
    {/if}
    <div class="lots">
      {#each ventes as { lot, ou } (lot.id)}
        <div class="lot">
          <p class="quoi"><b>{formatNombre(lot.qty)} SCU de {lot.name}</b><span class="c-legende">payés {formatNombre(lot.unit)} l'unité à {lot.tname}</span></p>
          {#if lot.cid == null}
            <p class="c-legende">Marchandise non reconnue : pas d'acheteur à proposer.</p>
          {:else if !ou.length}
            <p class="c-legende">Aucun acheteur relevé dans tes zones.</p>
          {:else}
            <ul class="ou">
              {#each ou as o, i (o.tv.id)}
                <li class={{ meilleur: i === 0 }}>
                  <span class="nom">{o.tv.nickname}</span>
                  <span class="gain c-ton-{o.profit >= 0 ? 'ok' : 'danger'}">{ecartCourt(o.profit)}</span>
                  <span class="c-legende">{formatNombre(o.price)} l'unité, {Math.round(o.min)} min, relevé il y a {age(o.hv)}{o.q < lot.qty - 0.5 ? `, n'en prend que ${formatNombre(o.q)}` : ''}</span>
                </li>
              {/each}
            </ul>
          {/if}
        </div>
      {/each}
    </div>
    {#if libre >= 8}
      <p class="reste">
        <b>Il reste {formatNombre(libre)} SCU de place.</b>
        {#if complements.length}
          Pour compléter :
          {#each complements as c, i (c.name + c.tb.id)}{i ? ' · ' : ' '}{formatNombre(c.q)} SCU de {c.name} {c.here ? 'ici même' : `à ${c.tb.nickname}`} (caisses : {c.parts.join(', ')}), à revendre à {c.tv.nickname} (+{court(c.gain)}, {Math.round(c.extra)} min de plus){/each}.
        {:else}
          Rien de rentable à proximité pour compléter, pars comme ça.
        {/if}
        {#if complements.length}<span class="c-legende"> {complements[0].range ? 'Ces caisses se rangent à côté de ce que tu portes déjà, d\'après le plan de ta soute.' : 'Les caisses indiquées sont les plus grandes que le vendeur, l\'acheteur et ton vaisseau acceptent tous : si elles ne se rangent pas à côté de ce que tu portes déjà, prends la taille en dessous.'}</span>{/if}
      </p>
    {/if}
    <div class="plan">
      <span class="c-mot">Plan de la soute</span>
      <Soute ajout={complements[0] ? { name: complements[0].name, qty: complements[0].q, sizes: complements[0].sizes } : null} />
    </div>
  </Tuile>
{/if}

<style>
  .ligne { flex: none; display: flex; align-items: center; gap: var(--e-4); padding: 10px var(--e-5); }
  .ligne p { flex: 1; min-width: 0; font-size: var(--t-petit); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .ligne b { color: var(--c-texte-fort); font-weight: 600; }
  .sep { display: inline-block; width: 1px; height: 12px; margin: 0 12px; background: var(--c-trait-fort); vertical-align: -1px; }
  .lots { display: flex; flex-direction: column; gap: var(--e-3); }
  .lot { display: flex; flex-wrap: wrap; align-items: center; gap: var(--e-3) var(--e-5); }
  p { margin: 0; }
  .quoi { flex: 0 1 300px; display: flex; flex-direction: column; gap: 3px; }
  .quoi b { font-size: var(--t-titre); font-stretch: var(--etroit); color: var(--c-texte-fort); }
  .ou { flex: 1 1 520px; display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: var(--e-3); margin: 0; padding: 0; list-style: none; }
  .ou li { display: grid; grid-template-columns: 1fr auto; gap: 2px 10px; padding: 8px 13px; border-radius: var(--r-moyen); background: var(--c-voile); box-shadow: inset 0 0 0 1px var(--c-trait); }
  .ou li.meilleur { background: var(--c-ok-fond); box-shadow: inset 0 0 0 1px rgba(111, 227, 176, 0.45); }
  .ou .nom { font-weight: 600; color: var(--c-texte-fort); }
  .ou .gain { font-weight: 600; font-variant-numeric: tabular-nums; }
  .ou .c-legende { grid-column: 1 / -1; line-height: 1.35; }
  .arrets { display: flex; flex-wrap: wrap; align-items: center; gap: var(--e-3) var(--e-5); padding-bottom: var(--e-3); margin-bottom: var(--e-3); border-bottom: 1px solid var(--c-trait); }
  .arrets .c-mot { flex: 0 1 300px; }
  .arrets ul { flex: 1 1 520px; display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: var(--e-3); margin: 0; padding: 0; list-style: none; }
  .arrets li { display: grid; grid-template-columns: 1fr auto; gap: 2px 10px; padding: 8px 13px; border-radius: var(--r-moyen); background: var(--c-voile); box-shadow: inset 0 0 0 1px var(--c-trait); }
  .arrets li.meilleur { background: var(--c-ok-fond); box-shadow: inset 0 0 0 1px rgba(111, 227, 176, 0.45); }
  .arrets .nom { font-weight: 600; color: var(--c-texte-fort); }
  .arrets .gain { font-weight: 600; font-variant-numeric: tabular-nums; }
  .arrets .c-legende { grid-column: 1 / -1; line-height: 1.35; }
  .plan { display: flex; flex-direction: column; gap: var(--e-3); margin-top: var(--e-4); padding-top: var(--e-4); border-top: 1px solid var(--c-trait); }
  .reste { margin-top: var(--e-3); font-size: var(--t-petit); line-height: 1.45; color: var(--c-texte); }
  .reste b { color: var(--c-texte-fort); }
</style>
