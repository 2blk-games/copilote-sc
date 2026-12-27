<script lang="ts">
  // La fiche d'une route : ce qu'elle rapporte, combien de temps elle prend et à quel point on peut s'y fier.
  // Les chiffres viennent du calcul (@copilote/trading) ; la fiche les range du plus décisif au plus fin.
  import { Icone, Pastille, formatNombre } from '@copilote/ui';
  import type { Route, SessionPlan } from '@copilote/trading';
  import { age, court, duree, ecartCourt, pc, tonChance } from './format';
  import { boxText, commonSizes, loadHold } from '@copilote/trading';
  import { trading } from '../lib/marche.svelte';
  import { chargerSoutes, soute } from '../lib/soute.svelte';
  import Soute from './Soute.svelte';
  chargerSoutes();

  let { route: x, plan = null, minutes = 0, prise = false, deja = null, onprendre, onvoir, onecarter }: {
    route: Route;
    /** Cette route puis la suite qu'elle ouvre jusqu'à la fin de la session. */
    plan?: SessionPlan | null;
    /** Temps de jeu compté pour la suite, en minutes. */
    minutes?: number;
    /** C'est la route en cours. */
    prise?: boolean;
    /** Ce que cette route a déjà rapporté au joueur. */
    deja?: { n: number; profit: number; min: number } | null;
    onprendre?: () => void;
    /** Ouvrir la fiche d'une route de la suite. */
    onvoir?: (r: Route) => void;
    /** « Ne plus proposer » cette marchandise ou ce terminal. */
    onecarter?: (quoi: 'marchandise' | 'terminal', id: number) => void;
  } = $props();

  /** Les tailles de caisse que le vendeur, l'acheteur et le vaisseau acceptent pour une marchandise de cette route. */
  function tailles(cid: number): number[] | undefined {
    const d = trading.donnees;
    const a = d?.prices.find((p) => p.id_terminal === x.tb.id && p.id_commodity === cid), v = d?.prices.find((p) => p.id_terminal === x.tv.id && p.id_commodity === cid);
    return a && v ? commonSizes(a, v, x.tb, x.tv, trading.reglages) : undefined;
  }
  /** La cargaison de la route, rangée dans la soute vide du vaisseau. */
  const lotsRoute = $derived(x.mix
    ? [{ key: 'c' + x.cid, name: x.name, qty: x.qE, sizes: tailles(x.cid) }, ...x.mix.map((m) => ({ key: 'c' + m.cid, name: m.name, qty: m.q, sizes: tailles(m.cid) }))]
    : [{ key: 'c' + x.cid, name: x.name, qty: x.qty, sizes: tailles(x.cid) }]);
  const range = $derived(soute.grilles && soute.formes.length ? loadHold(soute.grilles, lotsRoute, soute.formes) : null);

  const RISQUES = [{ nom: 'Risque faible', ton: 'ok' }, { nom: 'Risque moyen', ton: 'attention' }, { nom: 'Risque élevé', ton: 'danger' }] as const;
  const etapes = $derived([
    { nom: 'Rejoindre le départ', min: x.tApp, note: '' },
    { nom: 'Charger', min: x.tLoad, note: x.tb.is_auto_load ? 'automatique' : `${x.plan.n} caisses à la main` },
    { nom: 'Trajet', min: x.tLeg, note: x.distKnown ? '' : 'distance estimée' },
    { nom: 'Décharger', min: x.tUnload, note: x.tv.is_auto_load ? 'automatique' : 'à la main' },
  ].filter((e) => e.min > 0.5));
  const echelle = $derived(Math.max(x.best, x.profit, 1));
  const pos = (v: number) => Math.round(Math.max(0, Math.min(1, v / echelle)) * 1000) / 10;
  const stock = $derived(x.mix ? { nom: 'Remplissage attendu', part: x.fillE ?? x.conf } : x.pFull != null ? { nom: 'Stock suffisant', part: x.pFull } : { nom: 'Fiabilité estimée', part: x.conf });
</script>

<article class="fiche c-plaque" aria-label="Détail de la route">
  <header>
    <h2>{x.name}{#if x.mix}<span class="mixte"> + {x.mix.map((m) => m.name).join(' + ')}</span>{/if}</h2>
    <p class="chemin">
      <span><b>{x.tb.nickname}</b> <small>{x.tb.orbit_name}</small></span>
      <span class="fleche">→</span>
      <span><b>{x.tv.nickname}</b> <small>{x.tv.orbit_name}</small></span>
    </p>
    <div class="pastilles">
      {#if prise}<Pastille ton="info">Route en cours</Pastille>{/if}
      <Pastille ton={RISQUES[x.risk].ton}>{RISQUES[x.risk].nom}</Pastille>
      {#if x.plan.n > 30}<Pastille ton="attention">{x.plan.n} caisses à déplacer</Pastille>{/if}
      {#if !x.demKnown}<Pastille ton="neutre">Demande inconnue à l'arrivée</Pastille>{/if}
    </div>
    {#if onprendre && !prise}
      <button type="button" class="second prendre" onclick={onprendre}>Prendre cette route</button>
    {/if}
  </header>

  <div class="chiffres">
    <div><span class="c-mot">Profit attendu</span><span class="c-n2 c-ton-ok">{court(x.exp)}<span class="c-unite">aUEC</span></span></div>
    <div><span class="c-mot">Par heure</span><span class="c-n2">{court(x.eph)}</span></div>
    <div><span class="c-mot">Mise</span><span class="c-n2">{court(x.investTot || x.invest)}</span><span class="c-legende">rendement {pc(x.roi)}{x.bud > 0 ? `, ${pc(x.invest / x.bud)} du budget` : ''}</span></div>
  </div>

  <section>
    <h3 class="c-mot">Si la soute part pleine</h3>
    <div class="fourchette" role="img" aria-label="Profit soute pleine : de {court(x.worst)} à {court(x.best)}, {court(x.profit)} en comptant prudemment">
      <i class="bande" style:left="{pos(x.worst)}%" style:right="{100 - pos(x.best)}%"></i>
      <i class="repere" style:left="{pos(x.profit)}%"></i>
    </div>
    <div class="bornes">
      <span>Au pire <b>{court(x.worst)}</b></span>
      <span class="c-ton-accent">Prudent <b>{court(x.profit)}</b></span>
      <span>Au mieux <b>{court(x.best)}</b></span>
    </div>
  </section>

  <section>
    <h3 class="c-mot">Déroulé <span class="total">{x.distKnown ? '' : 'environ '}{duree(x.minutes)}</span></h3>
    <ol class="deroule">
      {#each etapes as e, i (e.nom)}
        <li style:flex-grow={Math.max(e.min, x.minutes * 0.14)} class={{ trajet: e.nom === 'Trajet' }}>
          <i></i>
          <b>{Math.round(e.min)} min</b>
          <span>{e.nom}{e.note ? `, ${e.note}` : ''}</span>
        </li>
      {/each}
    </ol>
  </section>

  <div class="bouts">
    <section>
      <h3 class="c-mot">Au départ</h3>
      <p class="prix"><b>{formatNombre(x.pb)}</b> <span class="c-unite">aUEC par SCU</span></p>
      <div class="chance">
        <span>{stock.nom}</span><b class="c-ton-{tonChance(stock.part)}">{pc(stock.part)}</b>
        <div class="c-barre {tonChance(stock.part)}" style:--p={Math.round(stock.part * 100)}><i></i></div>
      </div>
      <p class="c-legende">
        Dernier relevé il y a {age(x.hb)} : {formatNombre(x.stockSeen)} SCU en stock.
        {#if x.pFull != null}{x.hK} relevés sur {x.hN} avaient au moins {formatNombre(x.qty)} SCU ; chargement attendu {formatNombre(x.qE)} SCU.{:else}L'historique des stocks n'est pas encore analysé pour cette route.{/if}
      </p>
    </section>
    <section>
      <h3 class="c-mot">À l'arrivée</h3>
      <p class="prix"><b>{formatNombre(x.pvE)}</b> <span class="c-unite">aUEC par SCU, compté prudemment</span></p>
      {#if x.pSell != null}
        <div class="chance">
          <span>Revente possible</span><b class="c-ton-{tonChance(x.pSell)}">{pc(x.pSell)}</b>
          <div class="c-barre {tonChance(x.pSell)}" style:--p={Math.round(x.pSell * 100)}><i></i></div>
        </div>
      {/if}
      <p class="c-legende">
        Affiché à {formatNombre(x.pv)} il y a {age(x.hv)} ; plus bas {x.pKnown ? 'relevé' : 'estimé'} : {formatNombre(x.pvMin)}.
        {#if x.pSell != null}{x.sK} relevés sur {x.sN} montraient un acheteur capable de prendre ta cargaison.{/if}
      </p>
    </section>
  </div>

  <section>
    <h3 class="c-mot">Chargement</h3>
    <p>
      <b>{formatNombre(x.qty)} SCU</b> visés, {x.fill >= 0.995 ? 'soute pleine' : `${pc(x.fill)} de la soute`}{#if !range}, en {x.plan.n} caisses ({x.plan.parts.join(', ')}){/if}.
    </p>
    {#if range}
      <p>
        Dans ta soute : {#each range.lots as l, i (i)}{i ? ' · ' : ''}<b>{boxText(l.counts).join(', ') || 'rien'}</b>{range.lots.length > 1 ? ` de ${lotsRoute[i].name}` : ''}{/each}.
        {#if range.lots.some((l) => l.left > 0)}<span class="c-ton-attention"> {formatNombre(range.lots.reduce((a, l) => a + l.left, 0))} SCU ne se rangent pas avec les caisses proposées : compte sur {formatNombre(range.used)} SCU.</span>{/if}
      </p>
      <Soute lots={lotsRoute} />
    {/if}
    {#if x.mix}
      <p class="conseil">
        Soute mixte conseillée : prends tout le {x.name} disponible (environ {formatNombre(x.qE)} SCU), puis complète avec
        {#each x.mix as m, i (m.cid)}{i ? ' et ' : ''}<b>{formatNombre(m.q)} SCU de {m.name}</b>{/each}.
        Tout se revend à {x.tv.nickname}. Ces quantités sont des estimations prudentes, le stock réel peut différer.
      </p>
    {/if}
    <p class="c-legende">
      {#if x.planB}Si le stock manque, complète avec <b>{x.planB.name}</b> vers {x.planB.tv.nickname} ({court(x.planB.unit)} aUEC de marge par SCU).{:else}Pas de produit de repli rentable à ce terminal.{/if}
    </p>
    {#if x.alts?.length}
      <p class="autres"><span class="c-legende">Autres acheteurs</span>{#each x.alts as a (a.tv.id)}<span class="c-etiq">{a.tv.nickname} <b>{court(a.profit)}</b></span>{/each}</p>
    {/if}
  </section>

  {#if deja}
    <p class="deja"><Icone nom="fait" taille={15} /> Déjà faite {deja.n} fois : <b>{ecartCourt(deja.profit)} aUEC</b> réels en moyenne{deja.min ? `, en ${Math.round(deja.min)} min` : ''}.</p>
  {/if}
  {#if plan}
    <section class="session">
      <h3 class="c-mot">Ensuite, sur ta session <span class="total">{duree(minutes)} de jeu</span></h3>
      {#if plan.legs.length > 1}
        <ol class="suite">
          {#each plan.legs.slice(1) as l, i (i)}
            <li>
              {#if plan.gaps[i + 1] > 0.5}<span class="vide c-legende">{Math.round(plan.gaps[i + 1])} min à vide</span>{/if}
              <button type="button" disabled={!onvoir} onclick={() => onvoir?.(l)}>
                <span class="numero">{i + 2}</span>
                <span class="quoi"><b>{l.name}</b><span>{l.tb.nickname} <span class="fleche">→</span> {l.tv.nickname}</span></span>
                <span class="c-legende">{Math.round(l.core)} min</span>
                <span class="gain">+{court(l.exp)}</span>
              </button>
            </li>
          {/each}
        </ol>
        <p class="c-legende">
          Avec cette route en tête : <b>{court(plan.p)} aUEC</b> attendus en {plan.legs.length} trajets et {duree(plan.t)}{plan.home > 0.5 ? `, puis ${Math.round(plan.home)} min pour rentrer` : ''}.
          Maillon le moins sûr : {pc(plan.conf)}. La suite est recalculée à chaque vente, avec les prix du moment.
        </p>
      {:else}
        <p class="c-legende">Aucun autre trajet ne tient dans le temps qu'il te reste après celui-ci.</p>
      {/if}
    </section>
  {/if}
  {#if onecarter}
    <p class="ecarter">
      <span class="c-legende">Ne plus proposer</span>
      <button type="button" class="petit" onclick={() => onecarter('marchandise', x.cid)}>{x.name}</button>
      <button type="button" class="petit" onclick={() => onecarter('terminal', x.tb.id)}>{x.tb.nickname}</button>
      <button type="button" class="petit" onclick={() => onecarter('terminal', x.tv.id)}>{x.tv.nickname}</button>
    </p>
  {/if}
</article>

<style>
  .fiche { display: flex; flex-direction: column; gap: 20px; padding: 20px var(--e-5); overflow: auto; min-height: 0; }
  .fiche > :global(*) { flex: none; }
  header { display: flex; flex-direction: column; gap: var(--e-2); }
  h2 { margin: 0; font-size: var(--t-ecran); font-stretch: var(--etroit); line-height: 1.1; }
  .mixte { color: var(--c-texte-doux); font-weight: 500; }
  .chemin { margin: 0; display: flex; flex-wrap: wrap; align-items: center; gap: 4px 10px; color: var(--c-accent); }
  .chemin span { color: var(--c-texte-fort); }
  .chemin .fleche { color: var(--c-accent); }
  .chemin small { margin-left: 4px; font-size: var(--t-legende); color: var(--c-texte-doux); }
  .pastilles { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 4px; }
  .chiffres { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: var(--e-4); padding: 14px 0; border-block: 1px solid var(--c-trait); }
  .chiffres > div { display: flex; flex-direction: column; gap: 7px; min-width: 0; }
  section { display: flex; flex-direction: column; gap: var(--e-2); min-width: 0; }
  h3 { margin: 0; display: flex; align-items: baseline; gap: 10px; }
  h3 .total { font-size: var(--t-petit); letter-spacing: 0; text-transform: none; color: var(--c-texte-fort); }
  p { margin: 0; line-height: 1.45; }
  .c-legende { line-height: 1.45; }
  .c-legende b, .conseil b { color: var(--c-texte-fort); font-weight: 600; }

  .fourchette { position: relative; height: 10px; margin-top: 6px; border-radius: 5px; background: var(--c-creux); box-shadow: inset 0 0 0 1px var(--c-trait); }
  .bande { position: absolute; top: 2px; bottom: 2px; border-radius: 3px; background: linear-gradient(90deg, rgba(var(--rvb-accent), 0.25), rgba(111, 227, 176, 0.55)); }
  .repere { position: absolute; top: -4px; bottom: -4px; width: 3px; margin-left: -1.5px; border-radius: 2px; background: var(--c-accent); box-shadow: 0 0 0 3px rgba(var(--rvb-accent), 0.18); }
  .bornes { display: flex; justify-content: space-between; gap: var(--e-3); font-size: var(--t-legende); color: var(--c-texte-doux); }
  .bornes b { color: var(--c-texte-fort); font-variant-numeric: tabular-nums; }

  .deroule { display: flex; gap: 4px; margin: 4px 0 0; padding: 0; list-style: none; }
  .deroule li { flex: 1 1 0; min-width: 0; display: flex; flex-direction: column; gap: 3px; font-size: var(--t-mini); color: var(--c-texte-doux); line-height: 1.3; }
  .deroule i { height: 6px; margin-bottom: 5px; border-radius: 3px; background: rgba(var(--rvb-accent), 0.3); }
  .deroule .trajet i { background: var(--c-accent); }
  .deroule b { font-size: var(--t-petit); color: var(--c-texte-fort); font-variant-numeric: tabular-nums; }

  .bouts { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--e-5); }
  .prix b { font-size: var(--t-titre); font-stretch: 88%; font-variant-numeric: tabular-nums; color: var(--c-texte-fort); }
  .prix .c-unite { margin-left: 3px; }
  .chance { display: grid; grid-template-columns: 1fr auto; gap: 6px 10px; align-items: baseline; font-size: var(--t-petit); }
  .chance b { font-variant-numeric: tabular-nums; }
  .chance .c-barre { grid-column: 1 / -1; }
  .conseil { padding: 10px 12px; border-radius: var(--r-moyen); background: var(--c-info-fond); font-size: var(--t-petit); }
  .autres { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
  .autres .c-legende { margin-right: 4px; }
  .autres b { font-weight: 600; color: var(--c-texte-fort); }
  .deja { display: flex; align-items: center; gap: 8px; color: var(--c-ok-texte); font-size: var(--t-petit); }
  .deja b { color: var(--c-texte-fort); }
  header { position: relative; }
  .prendre { align-self: flex-start; margin-top: 6px; }
  .suite { display: flex; flex-direction: column; gap: 6px; margin: 2px 0 0; padding: 0; list-style: none; }
  .suite li { display: flex; flex-direction: column; gap: 4px; }
  .suite .vide { padding-left: 46px; }
  .suite button { display: grid; grid-template-columns: 26px minmax(0, 1fr) auto auto; gap: 12px; align-items: center; width: 100%; min-height: 0; padding: 9px 14px 9px 10px; text-align: left; font-weight: 400; font-size: var(--t-petit); color: var(--c-texte); }
  .suite button:disabled { opacity: 1; cursor: default; }
  .numero { display: grid; place-items: center; width: 26px; height: 26px; border-radius: 50%; background: var(--c-accent-fond); box-shadow: inset 0 0 0 1px rgba(var(--rvb-accent), 0.5); color: var(--c-accent-texte); font-weight: 600; font-size: var(--t-mini); }
  .suite .quoi { min-width: 0; display: flex; flex-direction: column; gap: 1px; }
  .suite .quoi b { color: var(--c-texte-fort); font-weight: 600; }
  .suite .quoi span { color: var(--c-texte-doux); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .suite .fleche { color: var(--c-accent); }
  .suite .gain { font-size: var(--t-titre); font-weight: 600; font-stretch: 88%; color: var(--c-ok-texte); font-variant-numeric: tabular-nums; white-space: nowrap; }
  .ecarter { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; padding-top: 12px; border-top: 1px solid var(--c-trait); }
  .ecarter .c-legende { margin-right: 4px; }
</style>
