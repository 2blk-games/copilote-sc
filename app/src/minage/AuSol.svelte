<script lang="ts">
  // « À pied et au ROC » : quelles gemmes ramasser, sur quelle planète ou lune, et où les vendre.
  // Les parts par astre viennent des fichiers du jeu (paquet gisements du patch) ; les prix, des relevés UEX
  // déjà lus pour le Trading. En haut les gemmes du mode, à gauche les astres classés, à droite la fiche.
  import { onMount } from 'svelte';
  import { Onglets, Pastille, formatNombre, fleches } from '@copilote/ui';
  import { evaluerAstres, gemmesAuSol, normaliser, ouTrouver, prixDeReference, type AstreEvalue, type ModeAuSol, type PaquetGisements } from '@copilote/minage';
  import { allowed, type UexTerminal } from '@copilote/trading';
  import { etat } from '../lib/etat.svelte';
  import { chargerLieux, ficheAstre } from '../lib/lieux.svelte';
  import { chargerMarche, enregistrerTrading, marche, reglagesTrading as r, trading } from '../lib/marche.svelte';
  import { ZONES } from '../lib/zones';
  import { age, court } from '../trading/format';

  const MODES = [{ id: 'main', nom: 'À la main' }, { id: 'roc', nom: 'Au ROC' }];
  const NOM_MODE: Record<ModeAuSol, string> = { main: 'à la main', roc: 'au ROC' };
  const CLE = 'copilote.minage.sol';

  let paquet = $state.raw<PaquetGisements | null>(null);
  let mode = $state<ModeAuSol>(localStorage.getItem(CLE) === 'main' ? 'main' : 'roc');
  let choisi = $state<string | null>(null);

  onMount(() => {
    void chargerLieux();
    void import('../../../donnees/patchs/5.0.0/gisements.json').then((g) => (paquet = g.default as unknown as PaquetGisements));
    if (!trading.donnees || Date.now() - (trading.donnees.at ?? 0) > 30 * 60_000) void chargerMarche();
  });
  function choisirMode(id: string) {
    mode = id === 'main' ? 'main' : 'roc';
    localStorage.setItem(CLE, mode);
  }

  interface Acheteur { t: UexTerminal; prix: number; heures: number }
  const lieuDe = (t: UexTerminal) => (t.moon_name ? `${t.moon_name}, ${t.orbit_name}` : (t.orbit_name ?? ''));

  /** Les acheteurs de chaque gemme dans les zones autorisées, le mieux payé d'abord. */
  const acheteurs = $derived.by(() => {
    const parGemme = new Map<string, Acheteur[]>();
    const d = trading.donnees;
    if (!paquet || !d) return parGemme;
    const idParNom = new Map([...d.comms.values()].map((c) => [normaliser(c.name), c.id]));
    for (const m of ['main', 'roc'] as const) {
      for (const g of gemmesAuSol(paquet, m)) {
        const id = idParNom.get(normaliser(g.nom_jeu));
        if (id == null) continue;
        const liste: Acheteur[] = [];
        for (const p of d.prices) {
          if (p.id_commodity !== id || !(p.price_sell > 0)) continue;
          const t = d.terms.get(p.id_terminal);
          if (t && allowed(t, { zone: r.zone, gate: r.gate, auto: false })) liste.push({ t, prix: p.price_sell, heures: Math.max(0, (trading.top / 1000 - p.date_modified) / 3600) });
        }
        if (liste.length) parGemme.set(g.id, liste.sort((a, b) => b.prix - a.prix || a.heures - b.heures));
      }
    }
    return parGemme;
  });
  const prix = $derived(new Map([...acheteurs].flatMap(([id, l]) => { const p = prixDeReference(l.map((a) => a.prix)); return p == null ? [] : [[id, p] as const]; })));
  const systemes = $derived(r.zone >= 2 ? ['stanton', 'pyro'] : ['stanton']);
  const noms = $derived(new Map((paquet ? [...gemmesAuSol(paquet, 'main'), ...gemmesAuSol(paquet, 'roc')] : []).map((g) => [g.id, g.nom])));
  const nom = (id: string) => noms.get(id) ?? id;

  const gemmes = $derived(
    (paquet ? gemmesAuSol(paquet, mode) : [])
      .map((g) => ({ ...g, prix: prix.get(g.id) ?? null, meilleur: acheteurs.get(g.id)?.[0] ?? null, ou: ouTrouver(paquet!, g.id, { mode, systemes }).find((x) => x.zone.genre === 'astre') ?? null }))
      .sort((a, b) => (b.prix ?? -1) - (a.prix ?? -1) || a.nom.localeCompare(b.nom, 'fr')),
  );
  const astres = $derived(paquet ? evaluerAstres(paquet, mode, prix, systemes) : []);
  const fiche = (a: AstreEvalue) => ficheAstre(a.zone.fiche ?? '');
  const titre = (a: AstreEvalue) => fiche(a)?.nom ?? a.zone.fiche ?? a.zone.id;
  const sousTitre = (a: AstreEvalue) => {
    const f = fiche(a), sys = a.zone.systeme === 'pyro' ? 'Pyro' : 'Stanton';
    return f?.genre === 'lune' && f.autour ? `Lune de ${f.autour}` : `Planète de ${sys}`;
  };
  /** L'astre où se trouve le joueur, d'après le lieu en direct. */
  const ici = $derived.by(() => {
    const chemin = new Set((etat.lieu?.chemin ?? []).map((x) => x.toLowerCase()));
    return chemin.size ? astres.find((a) => chemin.has(titre(a).toLowerCase())) ?? null : null;
  });
  const courant = $derived(astres.find((a) => a.zone.id === choisi) ?? ici ?? astres[0] ?? null);

  /** Un terminal posé sur l'astre de la fiche. */
  const surPlace = (t: UexTerminal, a: AstreEvalue) => {
    const n = titre(a).toLowerCase(), lune = (t.moon_name ?? '').toLowerCase();
    return fiche(a)?.genre === 'lune' ? lune === n : !lune && (t.orbit_name ?? '').toLowerCase() === n;
  };
  /** Pour la fiche : chaque gemme de l'astre avec ses acheteurs, ceux de l'astre en tête à prix égal. */
  const ventes = $derived(
    (courant?.parts ?? [])
      .slice()
      .sort((a, b) => (b.prix ?? -1) - (a.prix ?? -1))
      .map((x) => ({
        ...x,
        acheteurs: (acheteurs.get(x.materiau) ?? []).slice().sort((a, b) => b.prix - a.prix || Number(surPlace(b.t, courant!)) - Number(surPlace(a.t, courant!)) || a.heures - b.heures).slice(0, 3),
        ici: (acheteurs.get(x.materiau) ?? []).find((a) => surPlace(a.t, courant!)) ?? null,
      })),
  );
  const autreMode = $derived<ModeAuSol>(mode === 'main' ? 'roc' : 'main');
  const autre = $derived(paquet && courant ? evaluerAstres(paquet, autreMode, prix).find((a) => a.zone.id === courant.zone.id) ?? null : null);
  const depuis = $derived(trading.donnees?.at ? Math.round((trading.top - trading.donnees.at) / 60000) : null);
  const melange = (a: AstreEvalue) => a.parts.map((x) => `${nom(x.materiau)} ${formatNombre(Math.round(x.part_pct))} %`).join(', ');
  /** Rang d'une gemme par prix dans son astre (0 = la plus chère), pour l'intensité de son segment. */
  const rangPrix = (a: AstreEvalue, materiau: string) => a.parts.slice().sort((x, y) => (y.prix ?? -1) - (x.prix ?? -1)).findIndex((x) => x.materiau === materiau);
</script>

<div class="sol">
  <section class="situation c-plaque" aria-label="Ta récolte">
    <div class="champ">
      <span class="c-mot">Je récolte</span>
      <Onglets nom="Façon de récolter" choix={MODES} actif={mode} onchoisir={choisirMode} />
    </div>
    <div class="champ">
      <span class="c-mot">Zones</span>
      <Onglets nom="Zones autorisées" choix={ZONES} actif={String(r.zone)} onchoisir={(id: string) => { r.zone = Number(id); enregistrerTrading(); }} />
    </div>
    <p class="c-legende explication">
      {mode === 'roc' ? 'Le ROC casse les gisements de gemmes posés au sol.' : "Les petits gisements que l'on casse à pied."}
      Les parts sont celles des fichiers du jeu{paquet ? ` ${paquet.version_jeu}` : ''} : la part de chaque gemme parmi les gisements que le jeu fait apparaître sur l'astre, pas une densité.
    </p>
    <div class="actions">
      <button type="button" class="petit" disabled={marche.charge} onclick={chargerMarche}>{marche.charge ? 'Lecture…' : 'Actualiser les prix'}</button>
      <span class={['c-legende', { 'c-ton-attention': !!marche.erreur }]} role="status">
        {#if marche.erreur}UEX ne répond pas ({marche.erreur}){depuis != null ? ' : prix gardés' : ''}.{:else if depuis != null}Prix lus il y a {depuis < 1 ? "moins d'1" : depuis} min.{:else if marche.charge}Lecture des prix sur UEX…{/if}
      </span>
    </div>
  </section>

  {#if !paquet}
    <p class="c-vide etat" role="status">Lecture des gisements…</p>
  {:else}
    <ul class="gemmes" aria-label="Gemmes {NOM_MODE[mode]}">
      {#each gemmes as g, i (g.id)}
        <li class={['gemme', 'c-plaque', { premiere: i === 0 && g.prix != null }]}>
          <span class="c-mot">{g.nom}</span>
          {#if g.prix != null}
            <span class="c-n2">{court(g.prix)}<span class="c-unite">aUEC par SCU</span></span>
            <span class="c-legende">Mieux payée à <b>{g.meilleur!.t.nickname}</b> ({lieuDe(g.meilleur!.t)}) : {formatNombre(g.meilleur!.prix)}, relevé il y a {age(g.meilleur!.heures)}.</span>
          {:else}
            <span class="c-n2 sans">?</span>
            <span class="c-legende">{trading.donnees ? 'Aucun acheteur relevé dans tes zones.' : marche.erreur ? 'Pas de prix : UEX ne répond pas.' : 'Prix pas encore lus.'}</span>
          {/if}
          {#if g.ou}<span class="c-legende">La plus présente sur <b>{ficheAstre(g.ou.zone.fiche ?? '')?.nom ?? g.ou.zone.fiche}</b> : {formatNombre(Math.round(g.ou.part_pct))} % des gisements.</span>{/if}
        </li>
      {/each}
    </ul>

    <div class="deux">
      <section class="liste" aria-label="Planètes et lunes">
        <p class="c-legende tete">
          {astres.length} planètes et lunes{prix.size ? ', de la plus rentable à la moins rentable' : ''}.
          {#if !prix.size}Sans prix, le classement attend UEX ; les parts restent justes.{/if}
        </p>
        <ol class="c-defile" {@attach fleches}>
          {#each astres as a, i (a.zone.id)}
            <li>
              <button type="button" class={['astre', { choisie: courant === a }]} aria-pressed={courant === a} onclick={() => (choisi = a.zone.id)}>
                <span class="rang">{i + 1}</span>
                <span class="quoi">
                  <b>{titre(a)}{#if ici === a}<small class="c-ton-accent">tu y es</small>{/if}</b>
                  <span class="sous">{sousTitre(a)}{fiche(a)?.genre === 'lune' && a.zone.systeme === 'pyro' ? ', Pyro' : ''}</span>
                </span>
                <span class="melange">
                  <span class="segments" aria-hidden="true">{#each a.parts as x (x.materiau)}<i class="r{rangPrix(a, x.materiau)}" style:flex-grow={x.part_pct}></i>{/each}</span>
                  <span class="c-legende">{melange(a)}</span>
                </span>
                <span class="gain">
                  <b>{a.valeur != null ? court(a.valeur) : '?'}</b>
                  <span class="c-legende">par SCU</span>
                </span>
              </button>
            </li>
          {/each}
        </ol>
      </section>

      {#if courant}
        <article class="fiche c-plaque" aria-label="Détail de l'astre">
          <header>
            <h2>{titre(courant)}</h2>
            <p class="sous">{sousTitre(courant)}</p>
            <div class="pastilles">
              {#if courant.zone.systeme === 'pyro'}<Pastille ton="attention">Pyro</Pastille>{/if}
              {#if ici === courant}<Pastille ton="accent">Tu y es</Pastille>{/if}
            </div>
          </header>

          <div class="chiffres">
            <div>
              <span class="c-mot">Un SCU {NOM_MODE[mode]}</span>
              {#if courant.valeur != null}<span class="c-n2 c-ton-ok">{court(courant.valeur)}<span class="c-unite">aUEC en moyenne</span></span>{:else}<span class="c-n2 sans">?</span>{/if}
              {#if courant.valeur != null && courant.chiffre_pct < 99.5}<span class="c-legende">{formatNombre(Math.round(100 - courant.chiffre_pct))} % de la récolte n'a pas de prix relevé.</span>{/if}
            </div>
            <div>
              <span class="c-mot">La plus chère ici</span>
              <span class={['c-n2', { sans: !courant.plus_chere }]}>{courant.plus_chere ? nom(courant.plus_chere.materiau) : '?'}</span>
              {#if courant.plus_chere}<span class="c-legende">{formatNombre(courant.plus_chere.prix ?? 0)} aUEC par SCU, {formatNombre(Math.round(courant.plus_chere.part_pct))} % des gisements ici.</span>{/if}
            </div>
          </div>

          <section>
            <h3 class="c-mot">Ce que tu trouves {NOM_MODE[mode]}</h3>
            <ul class="parts">
              {#each courant.parts as x (x.materiau)}
                <li>
                  <span class="nom">{nom(x.materiau)}</span>
                  <span class="c-barre" style:--p={Math.round(x.part_pct)}><i></i></span>
                  <b>{formatNombre(Math.round(x.part_pct))} %</b>
                  <span class="c-legende">{x.prix != null ? `${court(x.prix)} par SCU` : 'pas de prix'}</span>
                </li>
              {/each}
            </ul>
          </section>

          <section>
            <h3 class="c-mot">Où vendre</h3>
            {#if !trading.donnees}
              <p class="c-legende">{marche.erreur ? "UEX ne répond pas : pas d'acheteurs à montrer pour l'instant." : 'Lecture des acheteurs sur UEX…'}</p>
            {:else}
              <ul class="ventes">
                {#each ventes as v (v.materiau)}
                  <li>
                    <span class="nom">{nom(v.materiau)}</span>
                    {#if v.acheteurs.length}
                      <span class="acheteurs">
                        {#each v.acheteurs as a (a.t.id)}
                          <span class={['c-etiq', { actif: surPlace(a.t, courant) }]} title="{lieuDe(a.t)}, relevé il y a {age(a.heures)}">{a.t.nickname} <b>{court(a.prix)}</b></span>
                        {/each}
                      </span>
                      <span class="c-legende">
                        {#if v.ici}Sur place : {v.ici.t.nickname} à {formatNombre(v.ici.prix)}.{:else}Pas d'acheteur relevé sur {titre(courant)}.{/if}
                      </span>
                    {:else}
                      <span class="c-legende">Aucun acheteur relevé dans tes zones.</span>
                    {/if}
                  </li>
                {/each}
              </ul>
            {/if}
          </section>

          {#if autre}
            <section>
              <h3 class="c-mot">Et {NOM_MODE[autreMode]}</h3>
              <p>{melange(autre)}{autre.valeur != null ? ` : ${court(autre.valeur)} aUEC par SCU en moyenne.` : '.'}</p>
              <button type="button" class="petit bascule" onclick={() => choisirMode(autreMode)}>Classer les astres {NOM_MODE[autreMode]}</button>
            </section>
          {/if}

          <p class="c-legende source">
            Gisements lus dans les fichiers du jeu {paquet.version_jeu}. Prix relevés par les joueurs sur UEX : ils bougent, vérifie au terminal avant de faire le trajet.
          </p>
        </article>
      {/if}
    </div>
  {/if}
</div>

<style>
  .sol { flex: 1; min-height: 0; display: flex; flex-direction: column; gap: var(--e-4); }
  .etat { padding: var(--e-6) var(--e-5); }

  .situation { flex: none; display: grid; grid-template-columns: max-content max-content minmax(0, 1fr) max-content; align-items: start; gap: var(--e-4) var(--e-5); padding: var(--e-4) var(--e-5); }
  .champ { display: flex; flex-direction: column; gap: 7px; }
  .champ :global(.rangee) { flex-wrap: nowrap; }
  .explication { margin: 0; padding-top: 22px; line-height: 1.45; max-width: 78ch; }
  .actions { display: flex; flex-direction: column; align-items: flex-end; gap: 7px; padding-top: 22px; }
  .actions .c-legende { line-height: 1.35; max-width: 230px; text-align: right; }

  .gemmes { flex: none; display: grid; grid-template-columns: repeat(auto-fit, minmax(0, 1fr)); grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: var(--e-4); margin: 0; padding: 0; list-style: none; }
  .gemme { display: flex; flex-direction: column; gap: 8px; min-width: 0; padding: var(--e-4) var(--e-5); }
  .gemme.premiere { box-shadow: inset 0 0 0 1px rgba(111, 227, 176, 0.45); }
  .gemme.premiere .c-n2 { color: var(--c-ok-texte, var(--c-ok)); }
  .sans { color: var(--c-texte-discret); }
  .gemme .c-legende { line-height: 1.4; }
  .c-legende b { color: var(--c-texte-fort); font-weight: 600; }

  .deux { flex: 1; min-height: 0; display: grid; grid-template-columns: minmax(0, 1.55fr) minmax(420px, 1fr); gap: var(--e-5); }
  .liste { display: flex; flex-direction: column; gap: var(--e-3); min-height: 0; }
  .tete { flex: none; margin: 0; min-height: 24px; display: flex; align-items: center; gap: 6px; }
  ol { flex: 1; min-height: 0; overflow: auto; margin: 0; padding: 0 6px 2px 0; list-style: none; display: flex; flex-direction: column; gap: 8px; }
  .astre {
    display: grid; grid-template-columns: 34px minmax(150px, 0.8fr) minmax(0, 1.5fr) 110px; align-items: center; gap: var(--e-4);
    width: 100%; min-height: 64px; padding: 10px 18px 10px 14px; border-radius: var(--r-grand); background: var(--plaque); box-shadow: inset 0 0 0 1px var(--c-trait);
    text-align: left; font-weight: 400; font-size: var(--t-petit); color: var(--c-texte);
  }
  .astre:hover { background: var(--plaque); box-shadow: inset 0 0 0 1px var(--c-trait-fort); }
  .astre.choisie { background: linear-gradient(180deg, rgba(var(--rvb-accent), 0.16), rgba(var(--rvb-accent), 0.07)); box-shadow: inset 0 0 0 1.5px var(--c-accent); }
  .rang { font-size: var(--t-fort); font-weight: 600; font-stretch: var(--etroit); color: var(--c-texte-discret); text-align: center; font-variant-numeric: tabular-nums; }
  .choisie .rang { color: var(--c-accent); }
  .quoi { min-width: 0; display: flex; flex-direction: column; gap: 3px; }
  .quoi b { font-size: var(--t-titre); font-weight: 600; font-stretch: var(--etroit); color: var(--c-texte-fort); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .quoi small { margin-left: 10px; font-size: var(--t-legende); font-weight: 500; }
  .sous { color: var(--c-texte-doux); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .melange { min-width: 0; display: flex; flex-direction: column; gap: 7px; }
  .melange .c-legende { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .segments { display: flex; gap: 2px; height: 6px; }
  .segments i { flex: 0 0 0; min-width: 3px; border-radius: 3px; background: var(--c-accent); }
  .segments .r1 { opacity: 0.5; }
  .segments .r2 { opacity: 0.26; }
  .segments .r3 { opacity: 0.14; }
  .gain { display: flex; flex-direction: column; gap: 3px; text-align: right; white-space: nowrap; }
  .gain b { font-size: var(--t-fort); font-weight: 600; font-stretch: var(--etroit); line-height: 1; color: var(--c-texte-fort); font-variant-numeric: tabular-nums; }

  .fiche { display: flex; flex-direction: column; gap: 20px; padding: 20px var(--e-5); overflow: auto; min-height: 0; }
  .fiche > :global(*) { flex: none; }
  .fiche header { display: flex; flex-direction: column; gap: var(--e-2); }
  h2 { margin: 0; font-size: var(--t-ecran); font-stretch: var(--etroit); line-height: 1.1; }
  .fiche p { margin: 0; line-height: 1.45; }
  .pastilles { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 4px; }
  .pastilles:empty { display: none; }
  .chiffres { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--e-4); padding: 14px 0; border-block: 1px solid var(--c-trait); }
  .chiffres > div { display: flex; flex-direction: column; gap: 7px; min-width: 0; }
  .chiffres .c-legende { line-height: 1.4; }
  .fiche section { display: flex; flex-direction: column; gap: var(--e-3); min-width: 0; }
  h3 { margin: 0; }
  .parts, .ventes { margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column; }
  .parts { gap: 10px; }
  .parts li { display: grid; grid-template-columns: 110px minmax(0, 1fr) 52px 110px; align-items: center; gap: var(--e-3); font-size: var(--t-petit); }
  .parts b { text-align: right; color: var(--c-texte-fort); font-variant-numeric: tabular-nums; }
  .parts .c-legende { text-align: right; white-space: nowrap; }
  .nom { font-weight: 600; color: var(--c-texte-fort); }
  .ventes { gap: 14px; }
  .ventes li { display: grid; grid-template-columns: 110px minmax(0, 1fr); gap: 6px var(--e-3); align-items: start; font-size: var(--t-petit); }
  .ventes .nom { padding-top: 3px; }
  .acheteurs { display: flex; flex-wrap: wrap; gap: 6px; }
  .acheteurs b { font-weight: 600; color: var(--c-texte-fort); font-variant-numeric: tabular-nums; }
  .ventes .c-legende { grid-column: 2; line-height: 1.4; }
  .bascule { align-self: flex-start; }
  .source { line-height: 1.45; padding-top: var(--e-3); border-top: 1px solid var(--c-trait); }

  @media (max-width: 1500px) {
    .situation { grid-template-columns: max-content max-content minmax(0, 1fr); }
    .explication { grid-column: 1 / -1; padding-top: 0; order: 3; }
  }
</style>
