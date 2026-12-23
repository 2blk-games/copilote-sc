<script lang="ts">
  // Calculateur de casse : la roche lue sur le panneau de scan du jeu (masse, résistance),
  // le vaisseau (reconnu par la télémétrie ou choisi), ses lasers et modules, un gadget.
  // `compact` : version panneau du tableau de bord (sans l'atelier d'équipement).
  // Mise en page : la roche à gauche, le cadran de puissance au centre (la roche tourne dedans,
  // le verdict s'écrit dessous), les lasers à droite.
  import { untrack } from 'svelte';
  import { Tuile, Pastille, Curseur, ListeDeroulante, type Ton } from '@copilote/ui';
  import { calculer, lasersPourTaille, vaisseauDepuisNom, type Tete } from '@copilote/minage';
  import { etat } from '../lib/etat.svelte';
  import { api } from '../lib/api';
  import { Hologramme } from '../lib/hologramme';
  import { construireRoche, echellePourMasse } from '../lib/roche';
  import { minage, enregistrerMinage, equipement, changerEquipement, paquet } from '../lib/minage.svelte';

  let { compact = false }: { compact?: boolean } = $props();

  // Lecture auto : toutes les 1,5 s pendant que l'écran est ouvert et le mode minage actif
  // (ou télémétrie absente). Trois lectures vides de suite = roche plus visée : on efface.
  let etatLecture = $state<'arret' | 'cherche' | 'lu' | 'erreur'>('arret');
  let messageLecture = $state('');
  $effect(() => {
    if (!minage.lectureAuto) { etatLecture = 'arret'; return; }
    const actif = () => etat.operateur === 'minage' || etat.connexions.telemetrie !== 'connectee';
    let vides = 0;
    let occupe = false;
    const tour = async () => {
      if (occupe || !actif()) return;
      occupe = true;
      try {
        const s = await api.lireScan();
        if (s) {
          vides = 0;
          etatLecture = 'lu';
          if (s.masse !== minage.masse || s.resistance !== minage.resistance) {
            minage.masse = s.masse;
            minage.resistance = s.resistance;
            minage.instabilite = s.instabilite ?? 0;
            minage.depuisEcran = true;
            enregistrerMinage();
          }
        } else {
          etatLecture = 'cherche';
          if (++vides >= 3 && minage.depuisEcran) {
            minage.masse = 0; minage.resistance = 0; minage.instabilite = 0; minage.depuisEcran = false;
            enregistrerMinage();
          }
        }
      } catch (e) {
        etatLecture = 'erreur';
        messageLecture = String(e);
      } finally {
        occupe = false;
      }
    };
    const premier = setTimeout(tour, 0);
    const id = setInterval(tour, 1500);
    return () => { clearTimeout(premier); clearInterval(id); };
  });

  // Saisie au clavier : Entrée passe au champ suivant, Échap efface la roche.
  function clavier(e: KeyboardEvent) {
    const champs = [...(e.currentTarget as HTMLElement).closest('.roche')!.querySelectorAll<HTMLInputElement>('input[type="number"]')];
    const i = champs.indexOf(e.target as HTMLInputElement);
    if (e.key === 'Enter' && i >= 0) {
      e.preventDefault();
      (champs[i + 1] ?? champs[0]).focus();
      (champs[i + 1] ?? champs[0]).select();
    } else if (e.key === 'Escape') {
      minage.masse = 0; minage.resistance = 0; minage.instabilite = 0; minage.depuisEcran = false;
      enregistrerMinage();
      champs[0].focus();
    }
  }
  function saisie() {
    minage.depuisEcran = false;
    enregistrerMinage();
  }

  const detecte = $derived(vaisseauDepuisNom(paquet, etat.vaisseau?.nom));
  const vaisseauId = $derived(minage.vaisseau || detecte || 'misc_prospector');
  const vaisseau = $derived(paquet.vaisseaux.find((v) => v.id === vaisseauId));
  const tetes = $derived(equipement(vaisseauId));
  const r = $derived(calculer(paquet, tetes, { masse: minage.masse, resistance: minage.resistance }, minage.gadget || null));
  const nomLaser = (id: string) => paquet.lasers.find((l) => l.id.toLowerCase() === id.toLowerCase())?.nom?.replace(' Mining Laser', '') ?? id;
  const nomGadget = (id: string | null) => paquet.gadgets.find((g) => g.id === id)?.nom ?? '';
  const pct = (x: number | null) => (x == null || !isFinite(x) ? '—' : `${Math.round(x * 100)} %`);

  const fois = (x: number) => (x > 9 ? 'plus de 9 fois' : `${x.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} fois`);

  const LIBELLES = {
    vide: ['Scanne une roche', 'Tape la masse et la résistance du panneau de scan.'],
    cassable: ['Cassable', ''],
    juste: ['Tout juste', 'Presque à fond : vise le haut de la zone verte.'],
    trop_fort: ['Trop puissant', 'Même au minimum, ça déborde : tire par petites rafales.'],
    a_plusieurs: ['À plusieurs lasers', 'Tous les lasers ensemble, au même réglage.'],
    impossible: ['Impossible', 'Pas assez de puissance : laisse-la, ou viens à plusieurs.'],
  } as const;
  const ton = $derived<Ton>(({ vide: 'neutre', cassable: 'ok', juste: 'attention', trop_fort: 'attention', a_plusieurs: 'attention', impossible: 'danger' } as const)[r.verdict]);
  // Le cadran de puissance : une échelle de 0 à 100 % de gaz sur trois quarts de tour.
  // L'arc allumé va jusqu'au gaz à donner et l'aiguille s'y pose.
  const DEPART = -135;
  const COURSE = 270;
  const angle = (part: number) => DEPART + COURSE * Math.min(1, Math.max(0, part));
  const point = (a: number, rayon: number) => {
    const t = (a * Math.PI) / 180;
    return `${(100 + rayon * Math.sin(t)).toFixed(2)} ${(100 - rayon * Math.cos(t)).toFixed(2)}`;
  };
  const arc = (rayon: number, de = DEPART, a = DEPART + COURSE) => `M${point(de, rayon)}A${rayon} ${rayon} 0 ${a - de > 180 ? 1 : 0} 1 ${point(a, rayon)}`;
  const graduations = Array.from({ length: 51 }, (_, i) => i * 2);
  const gaz = $derived(r.verdict === 'vide' || r.gaz == null ? null : Math.min(1, r.gaz));

  // La roche au centre : un hologramme fabriqué par l'app, dont la taille suit la masse.
  let toile = $state<HTMLCanvasElement | null>(null);
  let sans3d = $state(false);
  let rendu: Hologramme | null = null;
  $effect(() => {
    if (!toile) return;
    let h: Hologramme;
    try {
      h = new Hologramme(toile);
    } catch {
      sans3d = true;
      return;
    }
    h.corps(0.2);
    h.montrer(construireRoche(), true);
    h.echelle(untrack(() => echellePourMasse(minage.masse)));
    rendu = h;
    return () => { h.detruire(); if (rendu === h) rendu = null; };
  });
  $effect(() => rendu?.echelle(echellePourMasse(minage.masse)));
  // Quand le verdict change, la roche et les anneaux s'emballent puis se calent.
  let dernierVerdict = '';
  $effect(() => {
    const v = r.verdict;
    if (dernierVerdict && v !== dernierVerdict) rendu?.elan();
    dernierVerdict = v;
  });
  const choixVaisseaux = $derived([
    { id: '', nom: detecte ? `Celui du jeu (${paquet.vaisseaux.find((v) => v.id === detecte)?.nom})` : 'Celui du jeu (pas reconnu)' },
    ...paquet.vaisseaux.map((v) => ({ id: v.id, nom: v.nom ?? v.id })),
  ]);
  const choixGadgets = $derived([{ id: '', nom: 'Aucun' }, ...paquet.gadgets.map((g) => ({ id: g.id, nom: g.nom ?? g.id }))]);
  const choixLasers = $derived(lasersPourTaille(paquet, taille()).map((l) => ({ id: l.id.toLowerCase(), nom: l.nom?.replace(' Mining Laser', '') ?? l.id, detail: String(l.puissance) })));
  const choixModules = $derived([{ id: '', nom: 'Module vide' }, ...paquet.modules.map((m) => ({ id: m.id, nom: (m.nom?.replace(' Module', '') ?? m.id) + (m.actif ? ' (actif)' : '') }))]);

  function taille(): number {
    const l = paquet.lasers.find((x) => x.id.toLowerCase() === (vaisseau?.lasers_par_defaut[0] ?? '').toLowerCase());
    return l?.taille ?? 1;
  }
  function modifierTete(i: number, t: Partial<Tete>) {
    const copie = tetes.map((x) => ({ ...x, modules: [...x.modules] }));
    copie[i] = { ...copie[i], ...t };
    const l = paquet.lasers.find((x) => x.id.toLowerCase() === copie[i].laser.toLowerCase());
    copie[i].modules = copie[i].modules.slice(0, l?.emplacements_modules ?? 0);
    changerEquipement(vaisseauId, copie);
  }
  function modifierModule(i: number, j: number, id: string) {
    const m = [...tetes[i].modules];
    m[j] = id;
    modifierTete(i, { modules: m.filter((x, k) => x || k < j) });
  }
  const emplacements = (laser: string) => paquet.lasers.find((x) => x.id.toLowerCase() === laser.toLowerCase())?.emplacements_modules ?? 0;
</script>

<div class="cadre-minage">
<div class={{ minage: true, compact }}>
  <Tuile etiquette="La roche">
    <label class="case"><input type="checkbox" bind:checked={minage.lectureAuto} onchange={enregistrerMinage} /> Lire le scan à l'écran</label>
    {#if minage.lectureAuto}
      <div class="lecture">
        <Pastille ton={etatLecture === 'lu' ? 'ok' : etatLecture === 'erreur' ? 'danger' : 'neutre'}>
          {etatLecture === 'lu' ? 'Scan lu' : etatLecture === 'erreur' ? 'Lecture impossible' : 'Vise une roche et scanne-la'}
        </Pastille>
        {#if etatLecture === 'erreur'}<span class="doux">{messageLecture}</span>{/if}
      </div>
    {/if}

    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div class="roche" onkeydown={clavier}>
      <div class="champ">
        <label for="mi-masse">Masse{#if minage.depuisEcran}<small>lue à l'écran</small>{/if}</label>
        <div class="saisie"><input id="mi-masse" type="number" inputmode="numeric" min="0" step="1" bind:value={minage.masse} oninput={saisie} /><span>kg</span></div>
        <Curseur bind:value={minage.masse} min={0} max={30000} step={50} nom="Masse de la roche" oninput={saisie} />
      </div>
      <div class="champ">
        <label for="mi-resistance">Résistance</label>
        <div class="saisie"><input id="mi-resistance" type="number" inputmode="numeric" min="0" max="100" step="1" bind:value={minage.resistance} oninput={saisie} /><span>%</span></div>
        <Curseur bind:value={minage.resistance} min={0} max={100} step={1} nom="Résistance de la roche" oninput={saisie} />
      </div>
      <div class="champ">
        <label for="mi-instabilite">Instabilité</label>
        <div class="saisie"><input id="mi-instabilite" type="number" inputmode="decimal" min="0" step="0.01" bind:value={minage.instabilite} oninput={saisie} /></div>
      </div>
      <div class="champ">
        <span class="nom-champ">Gadget posé sur la roche</span>
        <ListeDeroulante bind:value={minage.gadget} choix={choixGadgets} nom="Gadget" onchange={enregistrerMinage} />
      </div>
    </div>
    <p class="aide">Tape la masse, Entrée, la résistance, Entrée. Échap efface la roche.</p>
  </Tuile>

  <div class="centre">
    <div class={['cadran', ton]} role="group" aria-label="Cadran de puissance du laser autour de la roche">
      <svg viewBox="0 0 200 200" aria-hidden="true">
        <g class="echelle">
          {#each graduations as g (g)}
            <path class={{ repere: g % 10 === 0 }} d="M{point(angle(g / 100), 96)}L{point(angle(g / 100), g % 10 === 0 ? 91 : 93.6)}" />
          {/each}
          {#each [0, 25, 50, 75, 100] as g (g)}
            <text x={point(angle(g / 100), 104.5).split(' ')[0]} y={point(angle(g / 100), 104.5).split(' ')[1]}>{g} %</text>
          {/each}
        </g>
        <path class="piste" d={arc(85)} />
        <path class={{ puissance: true, eteinte: gaz == null }} d={arc(85)} pathLength="100" stroke-dasharray="{(gaz ?? 0) * 100} 200" />
        <g class={{ aiguille: true, eteinte: gaz == null }} style:transform="rotate({angle(gaz ?? 0)}deg)">
          <path d="M100 5.5V24" />
          <path class="pointe" d="M100 27.5l-3-5h6z" />
        </g>
        {#key r.verdict}
          <g class="elan">
            <g class="tour t1"><path d={arc(64, 10, 95)} /><circle cx={point(10, 64).split(' ')[0]} cy={point(10, 64).split(' ')[1]} r="1.1" /></g>
            <g class="tour t2"><path d={arc(59, 150, 262)} /><circle cx={point(150, 59).split(' ')[0]} cy={point(150, 59).split(' ')[1]} r="1.1" /></g>
            <g class="tour t3"><path d={arc(54, 260, 400)} /><circle cx={point(260, 54).split(' ')[0]} cy={point(260, 54).split(' ')[1]} r="1.1" /></g>
          </g>
        {/key}
      </svg>
      {#if sans3d}
        <svg class="caillou" viewBox="0 0 100 100" aria-hidden="true"><path d="M22 58l6-24 20-12 24 6 10 22-8 22-26 8-18-8z M28 34l20 14 24-20 M48 48l-6 26 M48 48l26 2" /></svg>
      {:else}
        <canvas bind:this={toile} class={{ pale: r.verdict === 'vide' }} aria-hidden="true"></canvas>
      {/if}
      <div class="lecture-verdict" aria-live="polite">
        {#if r.verdict === 'vide'}
          <span class="verdict petit">{LIBELLES.vide[0]}</span>
          <span class="sous">{LIBELLES.vide[1]}</span>
        {:else}
          <span class="avant">Tu peux la casser ?</span>
          <span class={['verdict', ton, { petit: LIBELLES[r.verdict][0].length > 10 }]}>{LIBELLES[r.verdict][0]}</span>
          {#if r.gaz != null}<span class="gaz">{#if r.gaz > 1}Il faudrait <b>{fois(r.gaz)}</b> ta puissance{:else}Gaz à <b>{pct(r.gaz)}</b>{/if}</span>{/if}
          <span class="sous">{r.verdict === 'impossible' && r.gadgetConseille ? `Avec un ${nomGadget(r.gadgetConseille)}, ça passe.` : LIBELLES[r.verdict][1]}</span>
        {/if}
      </div>
    </div>
  </div>

  <Tuile etiquette="Tes lasers">
    <div class="champ">
      <span class="nom-champ">Vaisseau</span>
      <ListeDeroulante bind:value={minage.vaisseau} choix={choixVaisseaux} nom="Vaisseau" onchange={enregistrerMinage} />
    </div>

    {#if r.verdict !== 'vide'}
      <ul class="tetes">
        {#each r.tetes as t (t.index)}
          <li class={{ choisie: r.choisies.includes(t.index) }}>
            <span>{nomLaser(t.laser.id)}</span>
            <div class="barre"><i style:width={`${t.gaz > 9 ? 100 : Math.min(100, t.gaz * 100)}%`} class={{ trop: t.gaz > 1 }}></i></div>
            <b>{t.gaz > 9 ? 'trop faible' : pct(t.gaz)}</b>
          </li>
        {/each}
      </ul>
    {/if}

    {#if !compact}
      <details open>
        <summary>Équipement du {vaisseau?.nom ?? 'vaisseau'}</summary>
        <p class="aide">Le jeu ne dit pas ce qui est monté : à régler une fois.</p>
        {#each tetes as t, i (i)}
          <div class="tete">
            <span class="poste">{tetes.length > 1 ? `Laser ${i + 1}` : 'Laser'}</span>
            <ListeDeroulante value={t.laser} choix={choixLasers} nom="Laser" onchange={(id) => modifierTete(i, { laser: id })} />
            {#each Array(emplacements(t.laser)) as _, j (j)}
              <ListeDeroulante value={t.modules[j] ?? ''} choix={choixModules} nom="Module {j + 1}" onchange={(id) => modifierModule(i, j, id)} />
            {/each}
            {#if tetes.length > 1}
              <label class="case"><input type="checkbox" checked={!t.eteinte} onchange={(e) => modifierTete(i, { eteinte: !e.currentTarget.checked })} /> en jeu</label>
            {/if}
          </div>
        {/each}
        <button type="button" class="petit" onclick={() => changerEquipement(vaisseauId, [])}>Revenir à l'équipement d'origine</button>
      </details>
    {/if}
    <p class="note">
      <Pastille ton="neutre">Données {paquet.version_jeu}</Pastille>
      Lasers et modules lus dans les fichiers du jeu. Le calcul de casse suit le modèle des outils communautaires : à confirmer sur quelques roches.
    </p>
  </Tuile>
</div>
</div>

<style>
  .cadre-minage { container-type: inline-size; display: grid; align-items: center; height: 100%; }
  .minage { display: grid; grid-template-columns: minmax(260px, 1fr) minmax(320px, 1.25fr) minmax(260px, 1fr); gap: var(--e-5); align-items: center; }
  .centre { min-width: 0; }
  .case { display: flex; align-items: center; gap: var(--e-2); color: var(--c-texte); cursor: pointer; }
  .lecture { display: flex; gap: var(--e-2); align-items: center; flex-wrap: wrap; }
  .roche { display: flex; flex-direction: column; gap: var(--e-3); margin-top: var(--e-2); }
  .champ { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
  .champ label, .nom-champ { display: flex; align-items: baseline; justify-content: space-between; color: var(--c-texte-doux); font-size: var(--t-petit); }
  .champ label small { color: var(--c-ok-texte); }
  .saisie { position: relative; }
  .saisie input { width: 100%; min-height: 52px; padding-right: 48px; font-stretch: var(--etroit); font-size: 1.75rem; font-weight: 650; font-variant-numeric: tabular-nums; }
  .saisie input::-webkit-inner-spin-button { display: none; }
  .saisie span { position: absolute; right: 16px; top: 50%; transform: translateY(-50%); color: var(--c-texte-discret); pointer-events: none; }
  .aide { margin: var(--e-1) 0 0; color: var(--c-texte-discret); font-size: var(--t-legende); }
  .doux { color: var(--c-texte-doux); font-size: var(--t-legende); }

  /* Le cadran de puissance. Tout se mesure sur sa largeur (cqi). */
  .cadran { position: relative; width: 100%; max-width: min(660px, calc(68 * var(--vh, 1vh))); aspect-ratio: 1; margin: 5% auto 17%; container-type: inline-size; --teinte: var(--c-texte-doux); animation: c-arrivee 600ms var(--courbe) backwards; }
  .compact .cadran { max-width: min(480px, calc(50 * var(--vh, 1vh))); margin: 3% auto 15%; }
  .cadran.ok { --teinte: var(--c-ok); }
  .cadran.accent { --teinte: var(--c-accent); }
  .cadran.danger { --teinte: var(--c-danger); }
  .cadran::before { content: ''; position: absolute; inset: -6%; border-radius: 50%; background: radial-gradient(closest-side, rgba(127, 208, 255, 0.13), rgba(127, 208, 255, 0.04) 58%, transparent 72%); pointer-events: none; }
  .cadran > svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
  .echelle path { stroke: var(--c-texte-discret); stroke-width: 0.4; opacity: 0.55; }
  .echelle path.repere { stroke: var(--c-texte-fort); stroke-width: 0.7; opacity: 0.7; }
  .echelle text { fill: var(--c-texte-doux); font-size: 5.4px; font-stretch: var(--etroit); font-weight: 600; text-anchor: middle; dominant-baseline: central; font-variant-numeric: tabular-nums; }
  .piste { fill: none; stroke: rgba(140, 185, 255, 0.09); stroke-width: 4.5; stroke-linecap: round; }
  .puissance { fill: none; stroke: var(--teinte); stroke-width: 4.5; stroke-linecap: round; filter: drop-shadow(0 0 3px var(--teinte)); transition: stroke-dasharray 800ms var(--courbe), stroke 300ms, opacity 300ms; }
  .puissance.eteinte, .aiguille.eteinte { opacity: 0; }
  .aiguille, .tour, .elan { transform-origin: 100px 100px; }
  .aiguille { transition: transform 800ms var(--courbe), opacity 300ms; }
  .aiguille path { fill: none; stroke: var(--teinte); stroke-width: 0.9; transition: stroke 300ms; }
  .aiguille .pointe { fill: var(--teinte); stroke: none; transition: fill 300ms; }
  .tour path { fill: none; stroke: var(--c-accent); stroke-width: 0.5; opacity: 0.4; }
  .tour circle { fill: var(--c-accent); opacity: 0.85; }
  .tour.t1 { animation: tour 38s linear infinite; }
  .tour.t2 { animation: tour 52s linear infinite reverse; }
  .tour.t2 path { opacity: 0.3; }
  .tour.t3 { animation: tour 70s linear infinite; }
  .tour.t3 path { opacity: 0.22; }
  .elan { animation: elan 1500ms cubic-bezier(0.12, 0.7, 0.2, 1) backwards; }
  @keyframes tour { to { transform: rotate(360deg); } }
  @keyframes elan { from { transform: rotate(-260deg); } to { transform: rotate(0deg); } }
  .cadran canvas { position: absolute; inset: 13% 13% 17%; width: 74%; height: 70%; display: block; transition: opacity 400ms; }
  .cadran canvas.pale { opacity: 0.45; }
  .caillou { position: absolute; inset: 30%; width: 40%; height: 40%; fill: none; stroke: var(--c-texte-doux); stroke-width: 1; stroke-linejoin: round; }

  /* Le verdict s'écrit dans l'ouverture du bas du cadran. */
  .lecture-verdict { position: absolute; left: 0; right: 0; top: 81%; display: flex; flex-direction: column; align-items: center; text-align: center; gap: 2px; }
  .avant { color: var(--c-texte-doux); font-size: max(0.875rem, 2.8cqi); }
  .verdict { font-family: var(--police-titre); font-stretch: var(--etroit); font-weight: 700; font-size: 15cqi; line-height: 0.92; letter-spacing: -0.02em; color: var(--c-texte-fort); text-shadow: 0 0 28px color-mix(in srgb, var(--teinte) 45%, transparent); }
  .verdict.petit { font-size: 8.6cqi; }
  .verdict.ok { color: var(--c-ok); }
  .verdict.accent { color: var(--c-accent); }
  .verdict.danger { color: var(--c-danger); }
  .gaz { margin-top: var(--e-1); font-size: max(1.0625rem, 3.6cqi); color: var(--c-texte-doux); }
  .gaz b { font-stretch: var(--etroit); font-weight: 650; color: var(--c-texte-fort); font-variant-numeric: tabular-nums; }
  .sous { max-width: 62%; color: var(--c-texte-doux); font-size: var(--t-petit); }
  @media (prefers-reduced-motion: reduce) {
    .tour, .elan { animation: none; }
  }

  .tetes { margin: var(--e-2) 0 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: var(--e-2); }
  .tetes li { display: grid; grid-template-columns: minmax(0, 1fr) 70px 5.6em; align-items: center; gap: var(--e-2); color: var(--c-texte-doux); font-size: var(--t-petit); }
  .tetes li span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .tetes li b { text-align: right; font-weight: 550; font-variant-numeric: tabular-nums; }
  .tetes .choisie { color: var(--c-texte-fort); }
  .barre { height: 6px; border-radius: 3px; background: var(--c-creux); overflow: hidden; }
  .barre i { display: block; height: 100%; border-radius: 3px; background: var(--c-accent); transition: width var(--duree) var(--courbe); }
  .barre i.trop { background: var(--c-danger); }
  details { margin-top: var(--e-3); }
  .tete { display: flex; flex-direction: column; gap: var(--e-2); margin: var(--e-2) 0 var(--e-3); }
  .poste { color: var(--c-texte-doux); font-size: var(--t-petit); }
  .note { margin: var(--e-3) 0 0; color: var(--c-texte-discret); font-size: var(--t-legende); display: flex; gap: var(--e-2); align-items: center; flex-wrap: wrap; }

  @container (max-width: 880px) {
    .minage { grid-template-columns: 1fr; }
    .centre { order: -1; }
  }
</style>
