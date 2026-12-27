<script lang="ts">
  // « Routes » : les meilleurs trajets achat puis vente pour ton vaisseau, ta position et ta mise.
  // À gauche la liste, courte et comparable d'un coup d'œil ; à droite la fiche de la route choisie.
  import { ListeDeroulante, fleches } from '@copilote/ui';
  import { pastOf, routeKey, type Route } from '@copilote/trading';
  import { analyserHistorique, enregistrerTrading, marche, reglagesTrading as r, trading } from '../lib/marche.svelte';
  import { ecarter, estPrise, prendreRoute, session, valeurSession } from '../lib/session-trading.svelte';
  import EnSoute from './EnSoute.svelte';
  import FicheRoute from './FicheRoute.svelte';
  import MaSession from './MaSession.svelte';
  import { court, duree, pc, tonChance } from './format';

  const cle = routeKey;
  const chance = (x: Route) => (x.mix ? { nom: 'Remplissage', part: x.fillE ?? x.conf } : x.pFull != null ? { nom: 'Stock', part: x.pFull } : { nom: 'Fiabilité', part: x.conf });
  let choisie = $state<string | null>(null);
  /** Une route montrée depuis « Ma session » qui n'est pas dans les quinze de la liste. */
  let invitee = $state.raw<Route | null>(null);
  const parSession = $derived(r.sort === 'session');
  // « Sur ma session » : les trente meilleures par heure, reclassées par ce qu'elles rapportent avec la suite qu'elles ouvrent.
  const routes = $derived.by(() => {
    const base = trading.classement?.routes ?? [];
    if (!parSession) return base;
    return base.map((x) => ({ x, v: valeurSession(x).score })).sort((a, b) => b.v - a.v).slice(0, 15).map((e) => e.x);
  });
  const lignes = $derived(routes.map((x) => ({ x, c: chance(x), prise: estPrise(x) })));
  const courante = $derived(routes.find((x) => cle(x) === choisie) ?? (invitee && cle(invitee) === choisie ? (trading.calcul?.all.find((x) => cle(x) === choisie) ?? null) : null) ?? (session.vive && !session.route?.finie ? session.vive : null) ?? routes[0] ?? null);
  const plan = $derived(courante ? valeurSession(courante) : null);
  $effect(() => { if (trading.classement) void analyserHistorique(trading.classement.head); });
  function voir(x: Route) { invitee = x; choisie = cle(x); }

  const TRIS = [
    { id: 'session', nom: 'Profit sur ma session, suite comprise' },
    { id: 'eph', nom: 'Profit attendu par heure' },
    { id: 'exp', nom: 'Profit attendu par trajet' },
    { id: 'profit', nom: 'Profit prudent si le stock est complet' },
    { id: 'roi', nom: 'Rendement sur la mise' },
    { id: 'conf', nom: "Chance d'avoir le stock" },
  ];
</script>

<MaSession onvoir={voir} />
<EnSoute replie />

{#if !trading.donnees}
  <p class="c-vide etat" role="status">
    {#if marche.erreur}Impossible de joindre UEX pour le moment ({marche.erreur}). Vérifie ta connexion puis clique sur « Actualiser ».{:else}Lecture des prix et des stocks sur UEX…{/if}
  </p>
{:else if !routes.length}
  <p class="c-vide etat">
    Aucune route ne passe tes réglages pour l'instant. Ouvre « Réglages fins » et décoche « Masquer les routes au stock incertain » ou « Chargement automatique seulement », ou augmente la mise.
  </p>
{:else}
  <div class="deux">
    <section class="liste" aria-label="Routes">
      <div class="tete">
        <p class="c-legende" role="status">
          {#if marche.analyse}Analyse de l'historique des stocks : {marche.analyse.fait} sur {marche.analyse.total}…{:else}{trading.classement!.total} routes possibles avec tes réglages, les {routes.length} meilleures ici.{/if}
        </p>
        <div class="tri"><span class="c-legende">Classer par</span><ListeDeroulante nom="Classer par" choix={TRIS} value={r.sort ?? 'eph'} onchange={(id) => { r.sort = id; enregistrerTrading(); }} /></div>
      </div>
      <ol class="c-defile" {@attach fleches}>
        {#each lignes as { x, c, prise }, i (cle(x))}
          <li>
            <button type="button" class={['route', tonChance(x.conf), { choisie: courante === x, prise }]} aria-pressed={courante === x} onclick={() => (choisie = cle(x))}>
              <span class="rang">{i + 1}</span>
              <span class="quoi">
                <b>{x.name}{#if x.mix}<small> + {x.mix.map((m) => m.name).join(' + ')}</small>{/if}{#if prise}<em>en cours</em>{/if}</b>
                <span class="chemin">{x.tb.nickname} <span class="fleche">→</span> {x.tv.nickname}</span>
              </span>
              <span class="chance">
                <span class="c-legende">{c.nom}</span><b class="c-ton-{tonChance(c.part)}">{pc(c.part)}</b>
                <span class="c-barre {tonChance(c.part)}" style:--p={Math.round(c.part * 100)}><i></i></span>
              </span>
              <span class="fait"><b>{x.distKnown ? '' : '~ '}{duree(x.minutes)}</b><span class="c-legende">{Math.round(x.qty)} SCU</span></span>
              <span class="fait"><b>{court(x.investTot || x.invest)}</b><span class="c-legende">de mise</span></span>
              <span class="gain"><b>{court(x.exp)}</b><span class="c-legende">{court(x.eph)} par heure</span></span>
            </button>
          </li>
        {/each}
      </ol>
    </section>
    {#if courante}
      <FicheRoute route={courante} {plan} minutes={session.minutes} prise={estPrise(courante)} deja={pastOf(trading.ventes, courante)}
        onprendre={() => prendreRoute(courante)} onvoir={voir} onecarter={(quoi, id) => ecarter(quoi, id)} />
    {/if}
  </div>
{/if}

<style>
  .etat { padding: var(--e-6) var(--e-5); max-width: 70ch; line-height: 1.5; }
  .deux { flex: 1; min-height: 0; display: grid; grid-template-columns: minmax(0, 1.55fr) minmax(420px, 1fr); gap: var(--e-5); }
  .liste { display: flex; flex-direction: column; gap: var(--e-3); min-height: 0; }
  .tete { flex: none; display: flex; align-items: center; justify-content: space-between; gap: var(--e-4); min-height: 40px; }
  .tete p { margin: 0; }
  .tri { display: flex; align-items: center; gap: 10px; }
  .tri :global(.liste-deroulante), .tri > :global(div) { min-width: 290px; }
  ol { flex: 1; min-height: 0; overflow: auto; margin: 0; padding: 0 6px 2px 0; list-style: none; display: flex; flex-direction: column; gap: 8px; }
  .route {
    position: relative; display: grid; grid-template-columns: 34px minmax(0, 1fr) 132px 92px 84px 128px; align-items: center; gap: var(--e-4);
    width: 100%; min-height: 72px; padding: 12px 18px 12px 20px; border-radius: var(--r-grand); background: var(--plaque); box-shadow: inset 0 0 0 1px var(--c-trait);
    text-align: left; font-weight: 400; font-size: var(--t-petit); color: var(--c-texte);
  }
  .route::before { content: ''; position: absolute; left: 8px; top: 14px; bottom: 14px; width: 3px; border-radius: 2px; background: var(--c-ok); }
  .route.attention::before { background: var(--c-attention); }
  .route.danger::before { background: var(--c-danger); }
  .route:hover { background: var(--plaque); box-shadow: inset 0 0 0 1px var(--c-trait-fort); }
  .route.choisie { background: linear-gradient(180deg, rgba(var(--rvb-accent), 0.16), rgba(var(--rvb-accent), 0.07)); box-shadow: inset 0 0 0 1.5px var(--c-accent); }
  .rang { font-size: var(--t-fort); font-weight: 600; font-stretch: var(--etroit); color: var(--c-texte-discret); text-align: center; font-variant-numeric: tabular-nums; }
  .choisie .rang { color: var(--c-accent); }
  .quoi { min-width: 0; display: flex; flex-direction: column; gap: 3px; }
  .quoi b { font-size: var(--t-titre); font-weight: 600; font-stretch: var(--etroit); color: var(--c-texte-fort); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .quoi em { margin-left: 8px; padding: 1px 7px; border-radius: var(--r-petit); background: var(--c-accent-fond); color: var(--c-accent-texte); font-style: normal; font-size: var(--t-mini); font-weight: 600; font-stretch: normal; vertical-align: 2px; }
  .quoi small { font-size: var(--t-petit); font-weight: 500; color: var(--c-texte-doux); }
  .chemin { color: var(--c-texte-doux); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .fleche { color: var(--c-accent); margin: 0 3px; }
  .chance { display: grid; grid-template-columns: 1fr auto; align-items: baseline; gap: 6px 8px; }
  .chance b { font-variant-numeric: tabular-nums; }
  .chance .c-barre { grid-column: 1 / -1; display: block; }
  .fait, .gain { display: flex; flex-direction: column; gap: 3px; text-align: right; white-space: nowrap; }
  .fait b { font-weight: 600; color: var(--c-texte-fort); font-variant-numeric: tabular-nums; }
  .gain b { font-size: var(--t-fort); font-weight: 600; font-stretch: var(--etroit); line-height: 1; color: var(--c-texte-fort); font-variant-numeric: tabular-nums; }
</style>
