<script lang="ts">
  // Calculateur de casse : la roche lue sur le panneau de scan du jeu (masse, résistance),
  // le vaisseau (reconnu par la télémétrie ou choisi), ses lasers et modules, un gadget.
  // `compact` : version panneau du tableau de bord (sans l'atelier d'équipement).
  // Mise en page : la roche à gauche, le cadran du verdict au centre, les lasers à droite.
  import { Tuile, Pastille, Cadran, Curseur, ListeDeroulante, type ArcCadran, type Ton } from '@copilote/ui';
  import { calculer, lasersPourTaille, vaisseauDepuisNom, type Tete } from '@copilote/minage';
  import { etat } from '../lib/etat.svelte';
  import { api } from '../lib/api';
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

  const LIBELLES = {
    vide: ['Scanne une roche', 'Tape la masse et la résistance du panneau de scan.'],
    cassable: ['Cassable', ''],
    juste: ['Tout juste', 'Presque à fond : vise le haut de la zone verte.'],
    trop_fort: ['Trop puissant', 'Même au minimum, ça déborde : tire par petites rafales.'],
    a_plusieurs: ['À plusieurs lasers', 'Tous les lasers ensemble, au même réglage.'],
    impossible: ['Impossible', 'Pas assez de puissance : laisse-la, ou viens à plusieurs.'],
  } as const;
  const ton = $derived<Ton>(({ vide: 'neutre', cassable: 'ok', juste: 'accent', trop_fort: 'accent', a_plusieurs: 'accent', impossible: 'danger' } as const)[r.verdict]);
  // Le cadran : l'arc montre le gaz à donner (plein = à fond). Il fait un quart de tour quand le verdict change.
  const arcs = $derived<ArcCadran[]>([{ de: -140, a: 140, part: r.verdict === 'vide' ? 0 : Math.min(1, r.gaz ?? 0), ton, epaisseur: 7, nom: 'Gaz à donner' }]);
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

  <div class="centre" aria-live="polite">
    <Cadran nom="Verdict de casse" {arcs} cle={r.verdict}>
      {#if r.verdict === 'vide'}
        <span class="verdict petit">{LIBELLES.vide[0]}</span>
        <span class="sous">{LIBELLES.vide[1]}</span>
      {:else}
        <span class="avant">Tu peux la casser ?</span>
        <span class={['verdict', ton, { petit: LIBELLES[r.verdict][0].length > 10 }]}>{LIBELLES[r.verdict][0]}</span>
        {#if r.gaz != null}<span class="gaz">{#if r.gaz > 1}Il faudrait <b>{pct(Math.min(r.gaz, 9.99))}</b> de gaz{:else}Gaz à <b>{pct(r.gaz)}</b>{/if}</span>{/if}
        <span class="sous">{r.verdict === 'impossible' && r.gadgetConseille ? `Avec un ${nomGadget(r.gadgetConseille)}, ça passe.` : LIBELLES[r.verdict][1]}</span>
      {/if}
    </Cadran>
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
  .cadre-minage { container-type: inline-size; }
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

  .avant { color: var(--c-texte-doux); font-size: max(0.9375rem, 3.2cqi); }
  .verdict { font-family: var(--police-titre); font-stretch: var(--etroit); font-weight: 700; font-size: 19cqi; line-height: 0.9; letter-spacing: -0.02em; color: var(--c-texte-fort); max-width: 86%; }
  .verdict.petit { font-size: 12cqi; }
  .verdict.ok { color: var(--c-ok); }
  .verdict.accent { color: var(--c-accent); }
  .verdict.danger { color: var(--c-danger); }
  .gaz { margin-top: var(--e-2); font-size: max(1.0625rem, 4cqi); color: var(--c-texte-doux); }
  .gaz b { font-stretch: var(--etroit); font-weight: 650; color: var(--c-texte-fort); font-variant-numeric: tabular-nums; }
  .sous { max-width: 58%; margin-top: var(--e-1); color: var(--c-texte-doux); font-size: var(--t-petit); }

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
