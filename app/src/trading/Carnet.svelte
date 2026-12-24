<script lang="ts">
  // « Carnet de ventes » : chaque vente de marchandise lue dans le journal de l'app, ce qu'elle a vraiment rapporté,
  // et ce que le calcul annonçait. Au-dessus, le bilan et ce qu'il apprend (soute mal remplie, prix trop optimistes…).
  import { Tuile, formatNombre } from '@copilote/ui';
  import { trading } from '../lib/marche.svelte';
  import { session, tracesEnTexte } from '../lib/session-trading.svelte';
  import { court, ecartCourt, pc } from './format';

  // Prévu et obtenu : les routes prises dans « Ma session », avec ce que l'écran annonçait à ce moment-là.
  const traces = $derived(session.traces.slice(-60).reverse().map((t) => ({ t, o: t.outcome })));
  const q = $derived(session.bilan);
  const lecons = $derived.by(() => {
    const d: string[] = [];
    if (!q.n) return d;
    for (const t of q.stock) if (t.n) d.push(`Stock annoncé entre ${pc(t.from)} et ${pc(t.to)} (${pc(t.announced)} en moyenne) : la quantité visée a été chargée ${t.full} fois sur ${t.n}.`);
    if (q.loadVsExpected != null) d.push(`Tu as chargé ${pc(q.loadVsExpected)} de ce que l'app attendait, et ${pc(q.loadVsAim ?? 0)} de ce qu'elle visait.`);
    if (q.profit != null) d.push(`Profit réel : ${pc(q.profit)} du profit attendu.`);
    if (q.paid != null && Math.abs(q.paid - 1) > 0.01) d.push(`Prix payé : ${pc(q.paid)} du prix d'achat affiché.`);
    if (q.got != null) d.push(`Prix touché à la vente : ${pc(q.got)} du prix compté prudemment.`);
    if (q.minutes != null) d.push(`Durée réelle : ${pc(q.minutes)} de la durée annoncée.`);
    return d;
  });
  let copie = $state(false);
  async function copier() {
    try { await navigator.clipboard.writeText(tracesEnTexte()); copie = true; setTimeout(() => (copie = false), 2500); } catch { /* presse-papiers refusé */ }
  }

  const b = $derived(trading.bilan);
  const ventes = $derived(trading.ventes.slice(-200).reverse());
  const suivies = $derived(trading.ventes.filter((j) => j.profit != null));
  const cumul = $derived(suivies.reduce((a, j) => a + (j.profit as number), 0));
  const quand = (t: number) => new Date(t).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  /** L'écart du réel au prévu ; rien à dire quand il s'arrondit à zéro. */
  function ecart(reel: number | null | undefined, prevu: number | null | undefined): string {
    if (reel == null || !prevu) return '';
    const e = Math.round((reel / prevu - 1) * 100);
    return e ? `${e > 0 ? '+' : ''}${e} %` : '';
  }
  const s = (n: number) => (n > 1 ? 's' : '');

  /** Ce que le bilan apprend, en phrases : la v1 les donnait dans le même ordre. */
  const constats = $derived.by(() => {
    if (!b) return [];
    const d: string[] = [];
    if (b.fill < 0.8) d.push(`Ta soute part remplie à ${pc(b.fill)} en moyenne. Chaque SCU vide est du profit perdu : après un achat partiel, regarde « Pour compléter » dans l'encadré En soute.`);
    if (b.short > 0) d.push(`${b.short} achat${s(b.short)} sur ${b.nBuy} n'${b.short > 1 ? 'ont' : 'a'} pas rempli la place libre, signe probable d'un stock insuffisant sur place.`);
    if (b.pRatio != null && b.nP >= 2 && b.pRatio < 0.85) d.push(`Tes profits réels atteignent ${pc(b.pRatio)} de ce qui était annoncé sur ${b.nP} trajets : les prix UEX étaient trop optimistes sur ces routes.`);
    if (b.pRatio != null && b.nP >= 2 && b.pRatio >= 0.85) d.push(`Les profits annoncés se vérifient : tu as touché ${pc(b.pRatio)} du prévu sur ${b.nP} trajets.`);
    if (b.dRatio != null && b.nD >= 2) d.push(`Tes trajets durent ${pc(b.dRatio)} de la durée annoncée sur ${b.nD} mesures${Math.abs(b.dRatio - 1) > 0.15 ? ' : le calcul se recale à chaque vente' : ''}.`);
    if (b.priceGap != null && Math.abs(b.priceGap) > 0.03) d.push(`Tu paies en moyenne ${b.priceGap > 0 ? '+' : ''}${pc(b.priceGap)} par rapport au prix d'achat relevé par UEX.`);
    if (b.loadedShare != null && b.loadedShare < 0.5 && b.n >= 3) d.push(`Tu ne voyages chargé que ${pc(b.loadedShare)} du temps de séance. Prends une route dans « Ma session » : la suite proposée évite les retours à vide.`);
    if (b.roi != null && b.roi < 0.08 && b.n >= 2) d.push(`Le rendement sur la mise est faible (${pc(b.roi)}) : beaucoup d'argent immobilisé pour peu de gain. Classe les routes par profit par heure et regarde la mise.`);
    if (b.loss > 0) d.push(`${b.loss} trajet${s(b.loss)} vendu${s(b.loss)} à perte.`);
    if (b.refusals > 0) d.push(`${b.refusals} transaction${s(b.refusals)} refusée${s(b.refusals)} par le jeu.`);
    if (b.n < 3) d.push('Trop peu de trajets pour conclure : le bilan devient parlant après une dizaine de trajets.');
    return d;
  });
  const cal = $derived(trading.calibrage);
</script>

{#snippet prevuObtenu()}
  <Tuile etiquette="Prévu et obtenu" icone="copilote" note={`${session.traces.length} route${s(session.traces.length)} prise${s(session.traces.length)}, ${q.n} finie${s(q.n)}`} nue>
    {#snippet outils()}<button type="button" class="petit" onclick={copier} title="Copie toutes les estimations et leurs résultats, pour les faire analyser">{copie ? 'Copié' : 'Copier les données'}</button>{/snippet}
    {#if lecons.length}<ul class="constats lecons">{#each lecons as l (l)}<li>{l}</li>{/each}</ul>{/if}
    <table class="c-tableau">
      <thead><tr><th>Prise le</th><th>Route</th><th class="nombre">Stock annoncé</th><th class="nombre">Visé</th><th class="nombre">Attendu</th><th class="nombre">Chargé</th><th class="nombre">Profit attendu</th><th class="nombre">Profit réel</th><th class="nombre">Durée prévue</th><th class="nombre">Durée réelle</th></tr></thead>
      <tbody>
        {#each traces as { t, o } (t.at + '|' + t.cid)}
          <tr>
            <td class="quand">{quand(t.at)}</td>
            <td><b>{t.name}</b><span class="c-legende trajet">{t.from} <span class="fleche">→</span> {t.to}{t.auto ? ' · lancée par ton achat' : ''}{t.dropped ? ' · lâchée' : ''}{o?.elsewhere ? ' · vendue ailleurs' : ''}</span></td>
            <td class="nombre">{pc(t.forecast.pFull ?? t.forecast.conf)}<small>relevé de {Math.round(t.forecast.hb)} h : {formatNombre(t.forecast.stockSeen)}</small></td>
            <td class="nombre">{formatNombre(Math.round(t.forecast.qty))}</td>
            <td class="nombre">{formatNombre(Math.round(t.forecast.qE))}</td>
            <td class="nombre {o && o.bought > 0 ? (o.bought >= t.forecast.qty * 0.95 ? 'c-ton-ok' : o.bought >= t.forecast.qE * 0.8 ? '' : 'c-ton-attention') : ''}">{o ? (o.bought > 0 ? formatNombre(Math.round(o.bought)) : '—') : 'en cours'}</td>
            <td class="nombre">{court(t.forecast.exp)}</td>
            <td class="nombre {o?.profit == null ? '' : o.profit >= 0 ? 'c-ton-ok' : 'c-ton-danger'}">{#if o?.profit != null}{ecartCourt(o.profit)} <small>{ecart(o.profit, t.forecast.exp)}</small>{:else}—{/if}</td>
            <td class="nombre">{Math.round(t.forecast.core)} min</td>
            <td class="nombre">{#if o?.minutes != null}{Math.round(o.minutes)} min <small>{ecart(o.minutes, t.forecast.core)}</small>{:else}—{/if}</td>
          </tr>
        {/each}
      </tbody>
    </table>
  </Tuile>
  <p class="c-legende pied">
    Chaque route prise dans « Ma session » garde ce que l'écran annonçait à ce moment-là : stock, quantités, prix, profit, durée. À la vente, l'app note ce qui s'est vraiment passé. Tout reste sur ce PC.
  </p>
{/snippet}

<div class="carnet">
  {#if session.traces.length}{@render prevuObtenu()}{/if}
  {#if !trading.ventes.length}
    <p class="c-vide etat">
      Aucune vente de marchandise dans le journal pour l'instant. Fais un trajet : l'achat puis la vente apparaîtront ici tout seuls, avec le profit réel.
      Pour retrouver tes anciennes parties, importe l'historique depuis l'écran Session, onglet Journal.
    </p>
  {:else}
    {#if b}
      <div class="tuiles">
        <Tuile etiquette="Profit réel" icone="solde"><span class="c-n2 c-ton-{b.profit >= 0 ? 'ok' : 'danger'}">{ecartCourt(b.profit)}<span class="c-unite">aUEC</span></span><span class="c-legende">sur {b.n} trajet{s(b.n)}</span></Tuile>
        {#if b.perH != null}<Tuile etiquette="Par heure de séance" icone="horloge"><span class="c-n2">{court(b.perH)}</span><span class="c-legende">{b.hours.toFixed(1).replace('.', ',')} h de commerce</span></Tuile>{/if}
        {#if b.roi != null}<Tuile etiquette="Rendement" icone="commerce"><span class="c-n2">{pc(b.roi)}</span><span class="c-legende">de la mise</span></Tuile>{/if}
        <Tuile etiquette="Soute remplie" icone="charge"><span class="c-n2 c-ton-{b.fill >= 0.8 ? 'ok' : 'attention'}">{pc(b.fill)}</span><span class="c-legende">en moyenne au départ</span></Tuile>
        {#if b.loadedShare != null}<Tuile etiquette="Temps chargé" icone="vaisseau"><span class="c-n2">{pc(b.loadedShare)}</span><span class="c-legende">du temps de séance</span></Tuile>{/if}
      </div>
      <div class="deux">
        <Tuile etiquette="Ce que ça dit" icone="copilote" ton="voix">
          <ul class="constats">{#each constats as c (c)}<li>{c}</li>{/each}</ul>
          <p class="c-legende">Durées corrigées par un facteur de {cal.ktime.toFixed(2).replace('.', ',')} d'après {cal.kn} trajet{s(cal.kn)} mesuré{s(cal.kn)}.</p>
        </Tuile>
        <Tuile etiquette="Routes déjà faites" icone="carte" nue>
          <table class="c-tableau">
            <thead><tr><th>Route</th><th class="nombre">Fois</th><th class="nombre">Profit moyen</th><th class="nombre">Durée</th><th class="nombre">Par heure chargée</th><th class="nombre">Soute</th><th class="nombre">Réel / prévu</th></tr></thead>
            <tbody>
              {#each b.routes as x (x.names + x.from + x.where)}
                <tr>
                  <td><b>{x.names}</b><span class="c-legende trajet">{x.from} <span class="fleche">→</span> {x.where}</span></td>
                  <td class="nombre">{x.n}</td>
                  <td class="nombre c-ton-{x.profit >= 0 ? 'ok' : 'danger'}">{ecartCourt(x.profit)}</td>
                  <td class="nombre">{x.min ? `${Math.round(x.min)} min` : '—'}</td>
                  <td class="nombre">{x.min ? court(x.profit / (x.min / 60)) : '—'}</td>
                  <td class="nombre">{pc(x.fill)}</td>
                  <td class="nombre">{x.ratio != null ? pc(x.ratio) : '—'}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        </Tuile>
      </div>
    {/if}
    <Tuile etiquette="Ventes" icone="journal" note={`${suivies.length} vente${s(suivies.length)} suivie${s(suivies.length)}, ${ecartCourt(cumul)} aUEC`} nue>
      <table class="c-tableau">
        <thead><tr><th>Quand</th><th>Marchandise</th><th>Trajet</th><th class="nombre">SCU</th><th class="nombre">Profit réel</th><th class="nombre">Profit prévu</th><th class="nombre">Durée réelle</th><th class="nombre">Durée prévue</th></tr></thead>
        <tbody>
          {#each ventes as j (j.id)}
            <tr>
              <td class="quand">{quand(j.t)}</td>
              <td><b>{j.name}</b></td>
              <td>{j.from ?? '?'} <span class="fleche">→</span> {j.where || '?'}</td>
              <td class="nombre">{formatNombre(j.qty)}</td>
              <td class="nombre {j.profit == null ? '' : j.profit >= 0 ? 'c-ton-ok' : 'c-ton-danger'}" title={j.profit == null ? "L'achat de ce lot n'est pas dans le journal" : undefined}>{j.profit != null ? ecartCourt(j.profit) : '?'}</td>
              <td class="nombre">{#if j.pProfit != null}{court(j.pProfit)} <small>{ecart(j.profit, j.pProfit)}</small>{:else}—{/if}</td>
              <td class="nombre">{j.realMin != null ? `${Math.round(j.realMin)} min` : '—'}</td>
              <td class="nombre">{#if j.predMin != null}{Math.round(j.predMin)} min <small>{ecart(j.realMin, j.predMin)}</small>{:else}—{/if}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </Tuile>
    <p class="c-legende pied">
      La durée va du clic d'achat au clic de vente. Le profit prévu est le profit prudent calculé avec les prix UEX au moment de la vente : il n'est noté que pour les ventes faites pendant que l'app tourne.
    </p>
  {/if}
</div>

<style>
  .carnet { flex: 1; min-height: 0; overflow: auto; display: flex; flex-direction: column; gap: var(--e-4); padding-right: 6px; }
  .carnet > :global(*) { flex: none; }
  .etat { padding: var(--e-6) var(--e-5); max-width: 75ch; line-height: 1.5; }
  .tuiles { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: var(--e-4); }
  .tuiles :global(.c-legende) { display: block; margin-top: 8px; }
  .deux { display: grid; grid-template-columns: minmax(320px, 1fr) minmax(0, 1.7fr); gap: var(--e-4); align-items: start; }
  .constats { margin: 0 0 var(--e-3); padding-left: 18px; display: flex; flex-direction: column; gap: 9px; line-height: 1.45; font-size: var(--t-petit); }
  td b { color: var(--c-texte-fort); font-weight: 600; }
  .trajet { display: block; margin-top: 2px; }
  .fleche { color: var(--c-accent); margin: 0 4px; }
  .quand { white-space: nowrap; color: var(--c-texte-doux); font-variant-numeric: tabular-nums; }
  small { margin-left: 4px; font-size: var(--t-mini); color: var(--c-texte-doux); }
  .lecons { margin: 0; padding: var(--e-4) var(--e-5) var(--e-3) calc(var(--e-5) + 18px); }
  td small { display: inline; }
  .pied { margin: 0; max-width: 110ch; line-height: 1.45; }
</style>
