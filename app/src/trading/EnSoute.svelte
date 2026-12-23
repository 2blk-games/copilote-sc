<script lang="ts">
  // « En soute » : ce que le joueur transporte en ce moment (ses achats lus dans le journal de l'app),
  // où le vendre au mieux, et de quoi compléter la soute sans grand détour. N'apparaît que chargé.
  import { Tuile, formatNombre } from '@copilote/ui';
  import { sellOptions, topUps } from '@copilote/trading';
  import { trading, viderSoute } from '../lib/marche.svelte';
  import { age, court, ecartCourt } from './format';

  const lots = $derived(trading.suivi.cargo);
  const s = $derived(trading.reglages);
  const occupe = $derived(lots.reduce((a, l) => a + l.qty, 0));
  const libre = $derived(Math.max(0, s.cap - occupe));
  const ventes = $derived(trading.donnees ? lots.map((l) => ({ lot: l, ou: sellOptions(l, trading.donnees!, s, trading.top / 1000, trading.hist).slice(0, 3) })) : []);
  const destination = $derived(ventes.find((v) => v.ou.length)?.ou[0].tv ?? null);
  const complements = $derived(trading.donnees && libre >= 8 ? topUps(libre, destination, trading.donnees, s, trading.top / 1000) : []);
</script>

{#if lots.length}
  <Tuile etiquette="En soute" icone="charge" ton="voix" note={`${formatNombre(occupe)} SCU sur ${formatNombre(s.cap)}`}>
    {#snippet outils()}<button type="button" class="petit" onclick={viderSoute} title="À utiliser si la cargaison est perdue ou vendue sans que l'app l'ait vu">Ma soute est vide</button>{/snippet}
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
          {#each complements as c, i (c.name + c.tb.id)}{i ? ' · ' : ' '}{formatNombre(c.q)} SCU de {c.name} {c.here ? 'ici même' : `à ${c.tb.nickname}`}, à revendre à {c.tv.nickname} (+{court(c.gain)}, {Math.round(c.extra)} min de plus){/each}.
        {:else}
          Rien de rentable à proximité pour compléter, pars comme ça.
        {/if}
      </p>
    {/if}
  </Tuile>
{/if}

<style>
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
  .reste { margin-top: var(--e-3); font-size: var(--t-petit); line-height: 1.45; color: var(--c-texte); }
  .reste b { color: var(--c-texte-fort); }
</style>
