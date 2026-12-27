<script lang="ts">
  // « Ma session » : la zone de lancement du Trading. Sans route en cours, elle demande combien de temps on joue
  // et propose jusqu'à trois départs, un par goût du risque. Une route prise, elle la suit étape par étape
  // (rejoindre, charger, livrer, vendre) et déplie la suite jusqu'à la fin de la session. Tout est vendu :
  // elle montre ce que la route a vraiment rapporté et repropose trois suites.
  import { Icone, ListeDeroulante, Onglets, Pastille } from '@copilote/ui';
  import type { Route, SessionPlan } from '@copilote/trading';
  import { trading } from '../lib/marche.svelte';
  import { PROFILS, TRANCHES, choisirFin, choisirProfil, choisirTemps, lacherRoute, nomProfil, prendreRoute, session } from '../lib/session-trading.svelte';
  import { court, duree, ecartCourt, pc, tonChance } from './format';

  let { onvoir }: {
    /** Montrer la fiche d'une route dans la liste du dessous. */
    onvoir?: (r: Route) => void;
  } = $props();

  const tranches = TRANCHES.map((m) => ({ id: String(m), nom: duree(m).replace(' 00', '') }));
  const SYSTEMES = ['Stanton', 'Nyx', 'Pyro'];
  const fins = $derived([
    { id: '', nom: 'Peu importe' },
    ...[...(trading.donnees?.terms.values() ?? [])]
      .filter((t) => t.is_available_live && SYSTEMES.slice(0, trading.reglages.zone + 1).includes(t.star_system_name ?? ''))
      .sort((a, b) => (a.nickname ?? '').localeCompare(b.nickname ?? ''))
      .map((t) => ({ id: String(t.id), nom: `${t.nickname} (${t.orbit_name})` })),
  ]);

  const route = $derived(session.route);
  const a = $derived(session.avancee);
  const ETAPES = [
    { id: 'rejoindre', nom: 'Rejoindre' },
    { id: 'charger', nom: 'Charger' },
    { id: 'livrer', nom: 'Livrer' },
    { id: 'vendre', nom: 'Vendre' },
  ] as const;
  const rang = $derived(a ? ETAPES.findIndex((e) => e.id === a.phase) : -1);
  const consigne = $derived.by(() => {
    if (!route || !a) return '';
    switch (a.phase) {
      case 'rejoindre': return `Va à ${route.tbNom}.`;
      case 'charger': return `Achète ${Math.round(session.vive?.qty ?? route.qty)} SCU de ${route.name}.`;
      case 'livrer': return `${Math.round(a.left)} SCU en soute : va les vendre à ${route.tvNom}.`;
      case 'vendre': return a.sold > 0 ? `Encore ${Math.round(a.left)} SCU à vendre. Si l'acheteur est plein, regarde « En soute » plus bas.` : `Vends tes ${Math.round(a.left)} SCU ici.`;
      default: return '';
    }
  });
  const offres = $derived(session.offres.map((o) => ({ o, r: o.plan.legs[0] })));
  const suite = $derived(session.suite);
  const total = $derived((session.vive?.exp ?? route?.exp ?? 0) + (suite?.p ?? 0));
  const resume = (p: SessionPlan) => `${p.legs.length} trajet${p.legs.length > 1 ? 's' : ''} en ${duree(p.t)}`;
  const AIDE = Object.fromEntries(PROFILS.map((p) => [p.id, p.aide]));
</script>

<section class={['session c-plaque', { active: !!a }]} aria-label="Ma session">
  <div class="reglages">
    <h2 class="c-mot">Ma session</h2>
    <div class="champ">
      <span class="c-legende">{session.ecoule ? 'Le temps prévu est écoulé. Tu joues encore ?' : session.tempsConnu ? `Il te reste ${duree(session.minutes)}. Changer :` : 'Je joue encore'}</span>
      <Onglets nom="Temps de jeu restant" choix={tranches} actif={session.tempsConnu ? '' : session.ecoule ? '' : String(session.duree)} onchoisir={(id) => choisirTemps(Number(id))} />
    </div>
    <div class="champ">
      <span class="c-legende">Risque accepté pour la suite</span>
      <Onglets nom="Risque accepté" choix={PROFILS} actif={session.profil} onchoisir={(id) => choisirProfil(id as typeof session.profil)} />
    </div>
    <div class="champ fin">
      <span class="c-legende">Finir la session à</span>
      <ListeDeroulante nom="Finir la session à" choix={fins} value={session.finA} onchange={choisirFin} />
    </div>
  </div>

  {#if route && a}
    <div class="cours">
      <div class="tete">
        <span class="c-mot">Route en cours</span>
        <h3>{route.name} <span class="chemin">{route.tbNom} <span class="fleche">→</span> {route.tvNom}</span></h3>
        <div class="outils">
          {#if session.vive && onvoir}<button type="button" class="petit" onclick={() => onvoir(session.vive!)}>Voir la fiche</button>{/if}
          <button type="button" class="petit" onclick={lacherRoute}>Lâcher cette route</button>
        </div>
      </div>
      <ol class="etapes" aria-label="Étapes de la route">
        {#each ETAPES as e, i (e.id)}
          <li class={{ faite: i < rang, ici: i === rang }} aria-current={i === rang ? 'step' : undefined}>
            <i>{#if i < rang}<Icone nom="fait" taille={13} />{:else}{i + 1}{/if}</i><span>{e.nom}</span>
          </li>
        {/each}
      </ol>
      <p class="consigne">{consigne}</p>
      {#if !session.vive}<p class="c-legende">Cette route n'est plus dans les relevés d'UEX (stock ou prix changés) : les chiffres sont ceux du moment où tu l'as prise.</p>{/if}
      <div class="ensuite">
        <span class="c-mot">Ensuite</span>
        {#if suite}
          <ol>
            {#each suite.legs.slice(0, 4) as l, i (i)}
              <li>
                <button type="button" class="pas" disabled={!onvoir} onclick={() => onvoir?.(l)} title="Voir la fiche">
                  <b>{l.name}</b><span>{l.tb.nickname} <span class="fleche">→</span> {l.tv.nickname}</span><em>+{court(l.exp)}</em>
                </button>
              </li>
            {/each}
            {#if suite.legs.length > 4}<li class="autres">puis {suite.legs.length - 4} autre{suite.legs.length > 5 ? 's' : ''}</li>{/if}
          </ol>
          <p class="bilan"><b class="c-ton-ok">{court(total)}</b> attendus d'ici la fin de ta session{suite.home > 0.5 ? `, retour de ${Math.round(suite.home)} min compris` : ''}. Recalculé à chaque vente.</p>
        {:else}
          <p class="c-legende">Pas le temps pour un trajet de plus après celui-ci{session.finA ? ', retour compris' : ''}. Rallonge « Je joue encore » pour voir la suite.</p>
        {/if}
      </div>
    </div>
  {:else}
    <div class="choix">
      {#if route?.finie}
        <p class="faite">
          <Icone nom="fait" taille={16} />
          <span><b>{route.name}</b> vendu{route.finie.tid != null && route.finie.tid !== route.tv ? ' ailleurs que prévu' : ` à ${route.tvNom}`} :
            {#if route.finie.profit != null}<b class="c-ton-{route.finie.profit >= 0 ? 'ok' : 'danger'}">{ecartCourt(route.finie.profit)} aUEC</b> réels, pour {court(route.exp)} attendus.{:else}{Math.round(route.finie.sold)} SCU vendus (achat non vu, profit inconnu).{/if}
          </span>
          <button type="button" class="petit" onclick={lacherRoute}>Fermer</button>
        </p>
      {/if}
      <span class="c-mot">{route?.finie ? 'Choisis la suite' : 'Choisis ton départ'} <small>pour {duree(session.minutes)} de jeu. Acheter en jeu la marchandise d'une route la lance aussi.</small></span>
      {#if offres.length}
        <ul class="offres">
          {#each offres as { o, r } (o.profile)}
            <li class={['offre', `p-${o.profile}`]}>
              <button type="button" class="voir" disabled={!onvoir} onclick={() => onvoir?.(r)} title="Voir la fiche de cette route">
                <span class="genre"><b>{nomProfil(o.profile)}</b><small>{AIDE[o.profile]}</small></span>
                <span class="quoi"><b>{r.name}</b><span>{r.tb.nickname} <span class="fleche">→</span> {r.tv.nickname}</span></span>
                <span class="gain"><b>{court(o.plan.p)}</b><span class="c-legende">attendus sur la session</span></span>
                <span class="faits">
                  <Pastille ton={tonChance(o.plan.conf)}>Maillon le moins sûr {pc(o.plan.conf)}</Pastille>
                  <span class="c-legende">{resume(o.plan)}</span>
                </span>
              </button>
              <!-- Un seul bouton plein : le départ du goût du risque choisi. Les deux autres restent à portée, en second. -->
              <button type="button" class={['prendre', o.profile === session.profil ? 'principal' : 'second']} onclick={() => { choisirProfil(o.profile); prendreRoute(r); }}>Prendre</button>
            </li>
          {/each}
        </ul>
      {:else if trading.donnees}
        <p class="c-legende">Aucune suite ne tient dans {duree(session.minutes)} avec tes réglages. Rallonge le temps de jeu, ou assouplis les réglages fins.</p>
      {/if}
    </div>
  {/if}
</section>

<style>
  .session { flex: none; display: flex; flex-direction: column; gap: var(--e-4); padding: var(--e-4) var(--e-5); }
  .session.active { box-shadow: inset 0 0 0 1.5px var(--c-accent); }
  h2, h3, p, ol, ul { margin: 0; padding: 0; list-style: none; }
  .reglages { display: flex; flex-wrap: wrap; align-items: end; gap: 10px var(--e-5); min-width: 0; padding-bottom: var(--e-4); border-bottom: 1px solid var(--c-trait); }
  .reglages h2 { align-self: center; margin-right: var(--e-3); }
  .champ { display: flex; flex-direction: column; gap: 5px; min-width: 0; }
  .champ.fin { flex: 0 1 300px; margin-left: auto; }
  .champ :global(.rangee) { flex-wrap: nowrap; }
  .champ :global(.rangee button) { flex: 1; min-height: 32px; padding: 0 12px; font-size: var(--t-mini); white-space: nowrap; }
  .champ.fin :global(button), .champ.fin :global(select) { min-height: 32px; }
  .fleche { color: var(--c-accent); margin: 0 3px; }

  .cours { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.2fr); gap: 10px var(--e-5); align-content: start; min-width: 0; }
  .tete { grid-column: 1 / -1; display: flex; align-items: baseline; gap: var(--e-4); flex-wrap: wrap; }
  h3 { font-size: var(--t-titre); font-stretch: var(--etroit); color: var(--c-texte-fort); }
  h3 .chemin { margin-left: 8px; font-size: var(--t-petit); font-weight: 500; font-stretch: normal; color: var(--c-texte-doux); }
  .outils { margin-left: auto; display: flex; gap: 8px; }
  .etapes { display: flex; gap: 6px; }
  .etapes li { flex: 1; display: flex; align-items: center; gap: 8px; min-height: 36px; padding: 0 10px; border-radius: var(--r-moyen); box-shadow: inset 0 0 0 1px var(--c-trait); font-size: var(--t-petit); color: var(--c-texte-doux); white-space: nowrap; }
  .etapes i { display: grid; place-items: center; width: 20px; height: 20px; border-radius: 50%; box-shadow: inset 0 0 0 1px var(--c-trait-fort); font-style: normal; font-size: var(--t-mini); font-weight: 600; }
  .etapes .faite { color: var(--c-ok-texte); }
  .etapes .faite i { box-shadow: none; background: var(--c-ok-fond, rgba(111, 227, 176, 0.18)); }
  .etapes .ici { background: var(--c-accent-fond); box-shadow: inset 0 0 0 1px var(--c-accent); color: var(--c-accent-texte); font-weight: 600; }
  .etapes .ici i { background: var(--c-accent); box-shadow: none; color: var(--c-sur-accent); }
  .consigne { grid-column: 1; font-size: var(--t-corps, var(--t-petit)); color: var(--c-texte-fort); line-height: 1.4; }
  .cours > .c-legende { grid-column: 1; line-height: 1.4; }
  .ensuite { grid-column: 2; grid-row: 2 / span 3; display: flex; flex-direction: column; gap: 7px; min-width: 0; }
  .ensuite ol { display: flex; gap: 6px; min-width: 0; }
  .ensuite li { flex: 1 1 0; min-width: 0; }
  .ensuite .autres { flex: none; align-self: center; padding: 0 6px; font-size: var(--t-mini); color: var(--c-texte-doux); white-space: nowrap; }
  .pas { display: flex; flex-direction: column; align-items: flex-start; gap: 2px; min-height: 0; width: 100%; padding: 8px 11px; text-align: left; font-weight: 400; font-size: var(--t-mini); color: var(--c-texte-doux); }
  .pas:disabled { opacity: 1; cursor: default; }
  .pas b { font-size: var(--t-petit); font-weight: 600; color: var(--c-texte-fort); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%; }
  /* Le trajet passe à la ligne plutôt que d'être coupé : deux noms de station ne tiennent pas toujours sur une carte. */
  .pas span { max-width: 100%; line-height: 1.3; overflow-wrap: anywhere; }
  .pas em { font-style: normal; font-weight: 600; color: var(--c-ok-texte); font-variant-numeric: tabular-nums; }
  .bilan { font-size: var(--t-petit); color: var(--c-texte-doux); }
  .bilan b { font-size: var(--t-titre); font-stretch: 88%; font-variant-numeric: tabular-nums; }

  .choix { display: flex; flex-direction: column; gap: 9px; min-width: 0; }
  .choix .c-mot small { margin-left: 8px; font-size: var(--t-legende); letter-spacing: 0; text-transform: none; color: var(--c-texte-doux); font-weight: 400; }
  .faite { display: flex; align-items: center; gap: 10px; padding: 8px 12px; border-radius: var(--r-moyen); background: var(--c-voile); font-size: var(--t-petit); color: var(--c-ok-texte); }
  .faite span { flex: 1; color: var(--c-texte); }
  .faite b { color: var(--c-texte-fort); font-weight: 600; }
  .offres { display: grid; grid-template-columns: repeat(auto-fit, minmax(0, 1fr)); grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: 10px; }
  .offre { position: relative; display: flex; min-width: 0; border-radius: var(--r-grand); background: var(--plaque); box-shadow: inset 0 0 0 1px var(--c-trait); }
  .offre::before { content: ''; position: absolute; left: 8px; top: 12px; bottom: 12px; width: 3px; border-radius: 2px; background: var(--c-accent); }
  .offre.p-sur::before { background: var(--c-ok); }
  .offre.p-gain::before { background: var(--c-attention); }
  .voir { flex: 1; min-width: 0; display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 6px 12px; align-items: start; padding: 11px 12px 11px 22px; background: none; box-shadow: none; text-align: left; font-weight: 400; font-size: var(--t-petit); color: var(--c-texte); border-radius: var(--r-grand); }
  .voir:disabled { opacity: 1; cursor: default; }
  .genre { grid-column: 1 / -1; display: flex; align-items: baseline; flex-wrap: wrap; gap: 8px; min-width: 0; }
  .genre b { font-size: var(--t-mini); letter-spacing: 0.08em; text-transform: uppercase; color: var(--c-texte-fort); white-space: nowrap; }
  .genre small { font-size: var(--t-mini); color: var(--c-texte-doux); line-height: 1.3; }
  .quoi { min-width: 0; display: flex; flex-direction: column; gap: 2px; }
  .quoi b { font-size: var(--t-titre); font-weight: 600; font-stretch: var(--etroit); color: var(--c-texte-fort); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .quoi span { color: var(--c-texte-doux); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .gain { display: flex; flex-direction: column; gap: 2px; text-align: right; white-space: nowrap; }
  .gain b { font-size: var(--t-fort); font-weight: 600; font-stretch: var(--etroit); line-height: 1; color: var(--c-texte-fort); font-variant-numeric: tabular-nums; }
  .faits { grid-column: 1 / -1; display: flex; align-items: center; gap: 10px; min-width: 0; }
  .faits .c-legende { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .prendre { align-self: center; margin-right: 12px; flex: none; }
</style>
