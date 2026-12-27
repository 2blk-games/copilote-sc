<script lang="ts">
  // « Pertes » : la dernière minute avant un vaisseau perdu ou une mort, à rejouer (ADR 0045). À gauche les
  // minutes gardées, à droite la bande : toutes les mesures sur la même minute, une tête de lecture, et ce
  // qui s'est passé, lu dans les relevés.
  import { onDestroy, onMount } from 'svelte';
  import { fleches, formatNombre } from '@copilote/ui';
  import { NOMS_MARQUES, exemple, lire, nomsFaces, plages, releveA, suites, type Film, type Point } from '@copilote/pertes';
  import type { Gardee } from '@copilote/graphismes';
  import { api } from '../lib/api';
  import { etat } from '../lib/etat.svelte';
  import { pertes, relirePertes } from '../lib/pertes.svelte';
  import Schema from './SchemaVaisseau.svelte';

  const DEBUT = -60_000;
  let film = $state.raw<Gardee<Film> | null>(null);
  let estExemple = $state(false);
  let message = $state('');
  let coupe = $state(false);
  let aEffacer = $state(false);

  let t = $state(DEBUT);
  let joue = $state(false);
  let allure = $state(1);
  let note = $state('');

  onMount(() => {
    relirePertes().catch((e) => (message = `Pertes illisibles : ${e}`));
    api.lireConfig().then(({ config }) => (coupe = !!config.sansBoiteNoire)).catch(() => {});
  });

  // La minute ouverte : celle demandée, sinon la dernière. Relue si le moteur la complète (mort après le vaisseau).
  const cible = $derived(estExemple ? null : (pertes.liste?.find((p) => p.tsMs === pertes.choisie) ?? pertes.liste?.[0] ?? null));
  let ouverte: number | null = null;
  $effect(() => {
    const c = cible;
    if (!c) { if (!estExemple) { film = null; ouverte = null; } return; }
    let perime = false;
    api.lirePerte(c.tsMs).then((f) => {
      if (perime || !f) return;
      if (ouverte !== f.tsMs) poser(f);
      else film = f;
    }).catch((e) => { if (!perime) message = `Minute illisible : ${e}`; });
    return () => { perime = true; };
  });
  function poser(f: Gardee<Film>) {
    film = f;
    ouverte = f.tsMs;
    joue = false;
    note = f.donnees.note;
    aEffacer = false;
    t = f.donnees.points[0]?.t ?? DEBUT;
  }
  function choisir(tsMs: number) { estExemple = false; message = ''; pertes.choisie = tsMs; }
  function voirExemple() {
    estExemple = true;
    message = '';
    poser({ tsMs: 0, versionJeu: null, donnees: exemple() });
    ouverte = null;
  }

  const points = $derived(film?.donnees.points ?? []);
  const debut = $derived(Math.min(DEBUT, points[0]?.t ?? DEBUT));
  const fin = $derived(Math.max(0, points.at(-1)?.t ?? 0));
  const x = (ms: number) => ((ms - debut) / (fin - debut)) * 100;
  const lecture = $derived(film ? lire(film.donnees) : null);
  const ici = $derived(releveA(points, t));

  // ---- lecture
  let image = 0, avant = 0;
  function pas(ms: number) {
    if (!joue) return;
    t = Math.min(fin, t + (ms - avant) * allure);
    avant = ms;
    if (t >= fin) joue = false;
    else image = requestAnimationFrame(pas);
  }
  function basculer() {
    if (joue) { joue = false; return; }
    if (t >= fin) t = debut;
    joue = true;
    avant = performance.now();
    image = requestAnimationFrame(pas);
  }
  onDestroy(() => cancelAnimationFrame(image));
  function sauter(ms: number) { t = Math.min(fin, Math.max(debut, ms)); }

  // ---- la bande
  interface Piste { nom: string; trace: string; aire: string; valeur: (p: Point) => string; danger?: (p: Point) => boolean }
  const pct = (v?: number) => (v === undefined ? '' : `${Math.round(v * 100)} %`);
  function piste(nom: string, lireV: (p: Point) => number | undefined, max: number, valeur: Piste['valeur'], danger?: Piste['danger']): Piste | null {
    const l = suites(points, lireV);
    if (!l.length) return null;
    // 0 en bas (y 98), le plus haut en haut (y 4) : le trait ne se fait pas couper aux bords.
    const y = (v: number) => (98 - Math.min(1, Math.max(0, v / max)) * 94).toFixed(1);
    const lignes = l.map((s) => s.map((p) => `${x(p.t).toFixed(2)},${y(p.v)}`));
    return {
      nom, valeur, danger,
      trace: lignes.map((s) => `M${s.join('L')}`).join(''),
      aire: lignes.map((s, i) => `M${x(l[i][0].t).toFixed(2)},98L${s.join('L')}L${x(l[i].at(-1)!.t).toFixed(2)},98Z`).join(''),
    };
  }
  const nFaces = $derived(points.reduce((m, p) => Math.max(m, p.faces?.length ?? 0), 0));
  const vitesseMax = $derived(points.reduce((m, p) => Math.max(m, p.vitesse ?? 0), 1));
  const varie = (f: (p: Point) => number | undefined) => { const v = points.map(f).filter((n) => n !== undefined); return v.length > 0 && Math.max(...v) - Math.min(...v) > 0.02; };
  const enVol = $derived(points.some((p) => p.coque !== undefined));
  const pistes = $derived([
    ...nomsFaces(nFaces).map((nom, i) => piste(nom, (p) => p.faces?.[i], 1, (p) => pct(p.faces?.[i]), (p) => (p.faces?.[i] ?? 1) <= 0.02)),
    piste('Coque', (p) => p.coque, 1, (p) => pct(p.coque), (p) => (p.coque ?? 1) <= 0.25),
    piste('Vitesse', (p) => p.vitesse, vitesseMax, (p) => (p.vitesse === undefined ? '' : `${formatNombre(p.vitesse)} m/s`)),
    !enVol || varie((p) => p.sante) ? piste('Santé', (p) => p.sante, 1, (p) => pct(p.sante), (p) => (p.sante ?? 1) <= 0.25) : null,
    !enVol || varie((p) => p.oxygene) ? piste('Oxygène', (p) => p.oxygene, 1, (p) => pct(p.oxygene), (p) => (p.oxygene ?? 1) <= 0.1) : null,
  ].filter((p) => p !== null));
  const missiles = $derived(plages(points, (p) => p.missile));
  const boosts = $derived(plages(points, (p) => p.boost, 600));
  const lachers = $derived(points.filter((p, i) => i > 0 && p.leurres !== undefined && points[i - 1].leurres !== undefined && p.leurres < points[i - 1].leurres!).map((p) => p.t));

  let bande = $state<HTMLElement>();
  function viser(e: PointerEvent) {
    const r = bande!.getBoundingClientRect();
    sauter(debut + ((e.clientX - r.left) / r.width) * (fin - debut));
  }
  function presser(e: PointerEvent) {
    if (e.button) return;
    joue = false;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    viser(e);
  }
  function clavier(e: KeyboardEvent) {
    if (e.altKey || e.ctrlKey) return;
    const d = { ArrowLeft: -1000, ArrowRight: 1000, PageDown: -10_000, PageUp: 10_000 }[e.key];
    if (d) sauter(t + d);
    else if (e.key === 'Home') sauter(debut);
    else if (e.key === 'End') sauter(fin);
    else if (e.key === ' ') basculer();
    else return;
    e.preventDefault();
    if (d) joue = false;
  }
  const instant = (ms: number) => { const s = Math.round(Math.abs(ms) / 1000); return s === 0 ? '0 s' : `${ms < 0 ? '−' : '+'}${s} s`; };
  const REPERES = [-60, -45, -30, -15, 0].map((s) => s * 1000);
  /** Le fait en cours : le dernier passé. */
  const courant = $derived((lecture?.faits.filter((f) => f.t <= t).length ?? 0) - 1);

  // ---- ce que le joueur ajoute
  async function annoter(epingle: boolean) {
    if (!film || estExemple) return;
    const f = film;
    try {
      await api.annoterPerte(f.tsMs, note.trim(), epingle);
      film = { ...f, donnees: { ...f.donnees, note: note.trim(), epingle } };
      await relirePertes();
      message = '';
    } catch (e) { message = `Note non enregistrée : ${e}`; }
  }
  async function effacer() {
    if (!film) return;
    if (!aEffacer) { aEffacer = true; return; }
    try {
      await api.effacerPerte(film.tsMs);
      pertes.choisie = null;
      await relirePertes();
      message = 'Minute effacée.';
    } catch (e) { message = `Effacement refusé : ${e}`; }
    aEffacer = false;
  }
  async function garder() {
    try {
      const ts = await api.garderMinute();
      await relirePertes();
      choisir(ts);
      message = 'Minute gardée.';
    } catch (e) { message = String(e); }
  }

  const jour = (ms: number) => new Date(ms).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' });
  const heure = (ms: number) => new Date(ms).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  const lieuDe = (l: string[]) => [...l].reverse().slice(0, 2).join(', ');
</script>

<div class="page">
  <section class="c-plaque gauche" aria-label="Minutes gardées">
    <ul class="liste c-defile" {@attach fleches}>
      {#each pertes.liste ?? [] as p (p.tsMs)}
        {const actif = $derived(!estExemple && film?.tsMs === p.tsMs)}
        <li><button type="button" class={['ligne', p.donnees.genre, { choisie: actif }]} aria-current={actif} onclick={() => choisir(p.tsMs)}>
          <b>{NOMS_MARQUES[p.donnees.genre]}</b>
          <span>{p.donnees.nom ?? (p.donnees.genre === 'mort' ? 'À pied' : '')}</span>
          <small>{jour(p.tsMs)} à {heure(p.tsMs)}{p.donnees.epingle ? ', épinglée' : ''}</small>
        </button></li>
      {:else}
        {#if pertes.liste}<li class="c-vide rien">Aucune perte gardée. Au prochain vaisseau perdu ou à ta prochaine mort, la minute d'avant arrivera ici toute seule.</li>{/if}
      {/each}
    </ul>
    {#if coupe}<p class="c-legende attention">L'enregistrement est coupé dans Paramètres › Fonctions.</p>{/if}
    <button type="button" class="second" onclick={garder} disabled={etat.connexions.telemetrie !== 'connectee' || etat.mode === 'demo'} title="Garde la minute qui vient de passer, même sans perte : un beau combat, un atterrissage raté">Garder la minute passée</button>
    {#if film}<button type="button" aria-pressed={estExemple} onclick={voirExemple}>Voir un exemple</button>{/if}
    <p class="c-legende">Tout reste sur ton PC. Les 30 dernières sont gardées, plus celles que tu épingles.</p>
  </section>

  <section class="c-plaque fiche c-defile" aria-label="Dernière minute">
    {#if message}<p class="c-legende dit" role="status">{message}</p>{/if}
    {#if film && lecture}
      <header>
        <div>
          <h2>{estExemple ? 'Exemple inventé : ' : ''}{NOMS_MARQUES[film.donnees.genre]}{film.donnees.nom ? `, ${film.donnees.nom}` : ''}</h2>
          <span class="c-legende">{[lieuDe(film.donnees.lieu), estExemple ? '' : `${jour(film.tsMs)} à ${heure(film.tsMs)}`].filter(Boolean).join(', ')}</span>
        </div>
        {#if !estExemple}
          <div class="outils">
            <button type="button" class={['petit', { actif: film.donnees.epingle }]} aria-pressed={film.donnees.epingle} title="Une minute épinglée n'est jamais remplacée par les suivantes" onclick={() => annoter(!film!.donnees.epingle)}>{film.donnees.epingle ? 'Épinglée' : 'Épingler'}</button>
            <button type="button" class={['petit', { danger: aEffacer }]} onclick={effacer} onblur={() => (aEffacer = false)}>{aEffacer ? 'Effacer pour de bon' : 'Effacer'}</button>
          </div>
        {/if}
      </header>
      {#if lecture.conclusion}<p class="conclusion">{lecture.conclusion}</p>{/if}

      {#if points.length > 1}
        <div class="commandes">
          <button type="button" class="principal" onclick={basculer}>{joue ? 'Pause' : t >= fin ? 'Revoir' : 'Lire'}</button>
          <div class="allures" role="group" aria-label="Vitesse de lecture">
            {#each [1, 2, 4] as a (a)}<button type="button" class={['petit', { actif: allure === a }]} aria-pressed={allure === a} onclick={() => (allure = a)}>× {a}</button>{/each}
          </div>
          <span class="temps c-n2">{instant(t)}</span>
          <span class="c-legende">{t < 0 ? 'avant la perte' : t > 0 ? 'après' : 'la perte'}</span>
        </div>

        <div class="bande" style:--t={x(t)} style:--perte={x(0)}>
          <div class="noms">
            {#each pistes as p (p.nom)}<span>{p.nom}</span>{/each}
            {#if enVol}<span class="basse">Alertes</span>{/if}
          </div>
          <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
          <div class="traces" bind:this={bande} role="slider" tabindex="0" aria-label="Instant regardé" aria-valuemin={Math.round(debut / 1000)} aria-valuemax={Math.round(fin / 1000)} aria-valuenow={Math.round(t / 1000)} aria-valuetext={instant(t)}
            onpointerdown={presser} onpointermove={(e) => { if (e.buttons & 1) viser(e); }} onkeydown={clavier}>
            {#each pistes as p (p.nom)}
              <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path class="aire" d={p.aire} /><path class="trace" d={p.trace} /></svg>
            {/each}
            {#if enVol}
              <div class="alertes">
                {#each missiles as m (m.de)}<i class="missile" style:left="{x(m.de)}%" style:width="{Math.max(0.6, x(m.a) - x(m.de))}%"><span>Missile</span></i>{/each}
                {#each boosts as b (b.de)}<i class="boost" style:left="{x(b.de)}%" style:width="{Math.max(0.6, x(b.a) - x(b.de))}%"><span>Boost</span></i>{/each}
                {#each lachers as l (l)}<i class="leurre" style:left="{x(l)}%" title="Leurre lâché"></i>{/each}
              </div>
            {/if}
            <div class="axe" aria-hidden="true">{#each REPERES as r (r)}<span style:left="{x(r)}%" class={{ perte: r === 0 }}>{r === 0 ? 'Perte' : instant(r)}</span>{/each}</div>
            <i class="trait perte"></i><i class="trait tete"></i>
          </div>
          <div class="valeurs">
            {#each pistes as p (p.nom)}<b class={{ mal: !!ici && p.danger?.(ici) }}>{(ici && p.valeur(ici)) || '–'}</b>{/each}
          </div>
        </div>

        <div class="bas">
          {#if enVol}<Schema point={ici} />{/if}
          <div class="faits">
            <h3>Ce qui s'est passé</h3>
            {#if lecture.faits.length}
              <ol>
                {#each lecture.faits as f, i (i)}
                  <li><button type="button" class={[f.ton, { ici: i === courant }]} onclick={() => { joue = false; sauter(f.t); }}><span class="quand">{instant(f.t)}</span><span>{f.texte}</span></button></li>
                {/each}
              </ol>
            {:else}<p class="c-vide">Rien de marquant dans les relevés de cette minute.</p>{/if}
            <p class="c-legende">Lu dans la télémétrie du jeu, qui ne dit ni qui a tiré, ni avec quoi.</p>
          </div>
        </div>
      {:else}<p class="c-vide">La télémétrie du jeu n'a rien envoyé pendant cette minute : il n'en reste que l'heure et le lieu.</p>{/if}

      {#if !estExemple}
        <label class="note"><span class="c-legende">Ta note</span><input type="text" bind:value={note} maxlength="500" placeholder="Ce que tu feras autrement la prochaine fois" onchange={() => annoter(film!.donnees.epingle)} /></label>
      {/if}
    {:else if pertes.liste}
      <div class="accueil c-vide">
        <h2>Comprendre ce qui t'a coûté ton vaisseau</h2>
        <p>Quand tu perds un vaisseau ou que tu meurs, le Copilote garde la minute d'avant : chaque bouclier, la coque, ta vitesse, les alertes missile et tes leurres. Tu la rejoues ici, avec ce qui a lâché en premier.</p>
        <button type="button" class="principal" onclick={voirExemple}>Voir un exemple</button>
      </div>
    {/if}
  </section>
</div>

<style>
  .page { height: 100%; display: grid; grid-template-columns: minmax(230px, 280px) minmax(0, 1fr); gap: var(--e-3); }
  p, h2, h3 { margin: 0; }
  .gauche { display: flex; flex-direction: column; gap: var(--e-2); min-height: 0; padding: 14px; }
  .liste { flex: 1; min-height: 0; overflow: auto; list-style: none; margin: 0 -6px; padding: 0; }
  .ligne { display: flex; flex-direction: column; align-items: flex-start; justify-content: center; gap: 1px; width: 100%; padding: 9px 12px; background: none; box-shadow: none; text-align: left; font-weight: 400; }
  .ligne:hover { background: var(--c-voile); box-shadow: none; }
  .ligne.choisie { background: var(--c-accent-fond); box-shadow: inset 2px 0 0 var(--c-accent); }
  .ligne b { font-weight: 600; font-size: var(--t-petit); }
  .ligne.mort b, .ligne.vaisseau b { color: var(--c-danger-texte); }
  .ligne span { color: var(--c-texte); }
  .ligne span:empty { display: none; }
  .ligne small { font-size: var(--t-mini); color: var(--c-texte-doux); }
  .rien { padding: var(--e-3) 6px; }
  .attention { color: var(--c-attention-texte); }
  .fiche { min-height: 0; overflow: auto; display: flex; flex-direction: column; gap: var(--e-3); padding: 18px 22px; }
  .dit { color: var(--c-attention-texte); }
  header { display: flex; justify-content: space-between; gap: var(--e-4); }
  header h2 { font-size: 1.5rem; font-stretch: 86%; }
  .outils { display: flex; gap: 6px; align-items: start; }
  .conclusion { font-size: var(--t-titre); line-height: 1.35; color: var(--c-texte-fort); max-width: 68ch; text-wrap: pretty; }
  .commandes { display: flex; align-items: baseline; gap: var(--e-3); }
  .commandes .principal { min-width: 92px; align-self: center; }
  .allures { display: flex; gap: 4px; align-self: center; }
  .temps { min-width: 84px; text-align: right; }

  /* La bande d'enregistreur de vol : une piste par mesure, toutes sur la même minute. */
  .bande { --piste: clamp(26px, 4.4 * var(--vh, 1vh), 42px); display: grid; grid-template-columns: 122px minmax(0, 1fr) 72px; gap: 0 var(--e-3); }
  .noms, .valeurs { display: flex; flex-direction: column; font-size: var(--t-mini); }
  .noms span, .valeurs b { height: var(--piste); margin-bottom: 3px; display: flex; align-items: center; white-space: nowrap; }
  .noms { color: var(--c-texte-doux); }
  .noms .basse { height: 24px; }
  .valeurs b { font-weight: 600; font-size: var(--t-petit); font-variant-numeric: tabular-nums; color: var(--c-texte-fort); }
  .valeurs b.mal { color: var(--c-danger-texte); }
  .traces { position: relative; cursor: ew-resize; touch-action: none; user-select: none; border-radius: var(--r-petit); }
  .traces svg { display: block; width: 100%; height: var(--piste); margin-bottom: 3px; background: var(--c-creux); border-radius: 3px; }
  .aire { fill: var(--c-accent); opacity: 0.2; }
  .trace { fill: none; stroke: var(--c-accent); stroke-width: 1.8; stroke-linejoin: round; vector-effect: non-scaling-stroke; }
  .alertes { position: relative; height: 24px; background: var(--c-creux); border-radius: 3px; overflow: hidden; }
  .alertes i { position: absolute; top: 4px; bottom: 4px; border-radius: 3px; font-style: normal; font-size: 0.75rem; line-height: 16px; overflow: hidden; }
  .alertes span { padding-left: 5px; }
  .missile { background: var(--c-attention); color: var(--c-sur-attention); font-weight: 600; }
  .boost { background: var(--c-voile-fort); color: var(--c-texte); }
  .alertes .leurre { top: 0; bottom: 0; width: 3px; margin-left: -1px; border-radius: 0; background: var(--c-texte-fort); }
  .axe { position: relative; height: 22px; font-size: var(--t-mini); color: var(--c-texte-doux); font-variant-numeric: tabular-nums; }
  .axe span { position: absolute; top: 4px; transform: translateX(-50%); white-space: nowrap; }
  .axe span:first-child { transform: none; }
  .axe .perte { color: var(--c-danger-texte); font-weight: 600; }
  .trait { position: absolute; top: 0; bottom: 22px; width: 0; pointer-events: none; }
  .trait.perte { left: calc(var(--perte) * 1%); border-left: 1px dashed var(--c-danger); }
  .trait.tete { left: calc(var(--t) * 1%); border-left: 2px solid var(--c-texte-fort); margin-left: -1px; }
  .trait.tete::before { content: ''; position: absolute; top: -5px; left: -6px; width: 10px; height: 10px; border-radius: 50%; background: var(--c-texte-fort); }

  .bas { display: flex; gap: var(--e-6); align-items: flex-start; }
  .faits { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: var(--e-2); }
  .faits h3 { font-size: var(--t-petit); }
  ol { list-style: none; margin: 0; padding: 0; columns: 2 340px; column-gap: var(--e-4); }
  li { break-inside: avoid; }
  ol button { display: flex; align-items: baseline; gap: var(--e-3); width: 100%; min-height: 34px; padding: 6px 8px; background: none; box-shadow: none; text-align: left; font-weight: 400; color: var(--c-texte); }
  ol button:hover { background: var(--c-voile); box-shadow: none; }
  ol button.ici { background: var(--c-accent-fond); }
  .quand { flex: none; width: 46px; text-align: right; font-variant-numeric: tabular-nums; color: var(--c-texte-doux); }
  ol .danger { color: var(--c-danger-texte); }
  ol .attention { color: var(--c-attention-texte); }
  .note { display: flex; align-items: center; gap: var(--e-3); }
  .note span { flex: none; }
  .note input { flex: 1; min-width: 0; }
  .accueil { flex: 1; display: flex; flex-direction: column; justify-content: center; align-items: center; gap: var(--e-3); text-align: center; }
  .accueil p { max-width: 60ch; }
  @container (max-width: 900px) { .page { height: auto; grid-template-columns: 1fr; } .liste { max-height: 260px; } .bas { flex-direction: column; } }
</style>
