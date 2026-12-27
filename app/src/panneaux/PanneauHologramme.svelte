<script lang="ts">
  // La scène de l'écran Vol : le vaisseau piloté en hologramme, de trois quarts sur son plateau, dans la
  // bulle de son bouclier. Autour : son nom et ses états, une étiquette par face de bouclier, le bandeau
  // du saut quantique ou du missile, et en bas le conseil du copilote.
  // Les modèles sont générés sur le PC depuis le jeu (atelier/hologrammes) : l'app ne lit que ce dossier local.
  import { untrack } from 'svelte';
  import { Icone, formatDistance, formatDuree, type NomIcone } from '@copilote/ui';
  import { boucliersCoupes, conseilCopilote, faceFaible, tonNiveau, FACES } from '@copilote/domaine';
  import { etat } from '../lib/etat.svelte';
  import { NON_TRANSMIS, vehiculeMuet } from '../lib/vehicule-sol';
  import { alerteTenue, chargerTenue } from '../lib/tenue.svelte';
  import { api, type IndexHologrammes } from '../lib/api';
  import { emprunter, trouverVaisseau, RENDU, type Ancre, type Hologramme } from '../lib/hologramme';
  import { placer } from '../lib/etiquettes';
  import { pannes, type Gravite, type Systeme } from '../lib/zonesModele';

  let toile = $state<HTMLElement | null>(null);
  let index = $state<IndexHologrammes | null>(null);
  let message = $state('');
  let ancres = $state<{ x: number; y: number }[]>([]);
  let ancresPannes = $state.raw<Map<string, Ancre>>(new Map());
  let emprise = $state.raw({ x: 0, y: 0, l: 0, h: 0 });
  let taille = $state({ l: 0, h: 0 });
  let pret = $state(false);
  let rendu: Hologramme | null = null;
  let charge: string | null = null;

  const lireIndex = () => api.hologrammesIndex().then((i) => (index = i)).catch(() => (index = null));
  lireIndex();

  const v = $derived(etat.vaisseau);
  const muet = $derived(vehiculeMuet(etat));
  const vol = $derived(etat.vol);
  const q = $derived(etat.quantum);
  const nom = $derived(v?.nom ?? null);
  // La classe du jeu (RSI_Hermes) est la clé de l'index ; à défaut, on cherche par le nom.
  const entree = $derived.by(() => {
    if (!index) return null;
    const cle = v?.classe?.toLowerCase();
    const directe = cle ? index.vaisseaux[cle] : undefined;
    return directe ? { classe: cle!, ...directe } : trouverVaisseau(index.vaisseaux, nom);
  });
  const donnees = $derived(entree && index ? index.vaisseaux[entree.classe] : null);
  /** Sur un clic, pour qui a coupé la fabrication automatique (Paramètres › Fonctions). */
  let refus = $state('');
  async function fabriquer() {
    if (!v?.classe) return;
    refus = '';
    try { await api.genererHologramme(v.classe, v.nom); await lireIndex(); } catch (e) { refus = String(e); }
  }
  const sansModele = $derived(!entree?.fichier);

  // Tant que le modèle manque, ou qu'il date d'avant les vraies couleurs, l'app le génère peut-être en fond
  // (ADR 0009 et 0029) : on relit l'index toutes les 3 s. L'ancien modèle reste affiché en attendant.
  const aJour = $derived(!!entree?.fichier && ((donnees?.rendu ?? 1) >= RENDU || !!donnees?.echec));
  $effect(() => {
    if (!nom || aJour) return;
    const minuteur = setInterval(lireIndex, 3000);
    return () => clearInterval(minuteur);
  });

  // Les systèmes en alerte. La télémétrie juge un système entier : toutes ses pièces s'allument ensemble.
  const enPanne = $derived(pannes(etat.alarmes, v?.energie ?? null));
  const clePannes = $derived(enPanne.map((p) => `${p.systeme}${p.gravite}`).join());

  $effect(() => {
    if (!toile) return;
    let pret3d: ReturnType<typeof emprunter>;
    try {
      pret3d = emprunter('vaisseau', toile);
    } catch (e) {
      message = `Affichage 3D indisponible : ${e}`;
      return;
    }
    const cadre = toile;
    rendu = pret3d.rendu;
    rendu.surCadrage = () => {
      ancres = rendu?.ancres() ?? [];
      ancresPannes = rendu?.ancresZones(enPanne.map((p) => p.systeme)) ?? new Map();
      if (rendu) emprise = rendu.emprise();
      taille = { l: cadre.clientWidth, h: cadre.clientHeight };
    };
    return () => { pret3d.rendre(); rendu = null; charge = null; pret = false; };
  });

  $effect(() => {
    const fichier = entree?.fichier;
    // La même classe a un nouveau fichier quand son rendu change : la clé porte les deux.
    const cle = `${fichier}#${donnees?.rendu ?? 1}`;
    const r = rendu;
    if (!r || !fichier || cle === charge) return;
    charge = cle;
    // Un modèle déjà affiché reste en place pendant que le suivant s'ouvre.
    const attente = setTimeout(() => { if (!pret) message = 'Chargement du modèle…'; }, 150);
    r.charger(cle, () => api.hologramme(fichier), { aretes: 38, cadrage: 'pose' })
      .then((fait) => {
        if (!fait || rendu !== r) return;
        message = '';
        pret = true;
        r.bouclier(boucliersCoupes(etat.vaisseau) ? null : etat.vaisseau?.boucliers?.faces ?? null);
      })
      .catch((e) => { if (rendu === r) message = `Modèle illisible : ${e}`; })
      .finally(() => clearTimeout(attente));
  });

  $effect(() => rendu?.etat(v?.coque ?? null));
  // Boucliers éteints : pas de bulle autour du vaisseau.
  $effect(() => { const f = boucliersCoupes(v) ? null : v?.boucliers?.faces ?? null; if (pret) rendu?.bouclier(f); });

  $effect(() => {
    void clePannes;
    if (!pret) return;
    untrack(() => rendu?.zones(new Map(enPanne.filter((p) => p.gravite > 0).map((p) => [p.systeme as Systeme, p.gravite as Gravite]))));
  });

  // Étiquettes des faces : posées vers l'extérieur de la bulle, reliées à leur face par un trait.
  const LARGEUR = 112;
  /** Rapproché, le modèle sort du cadre : ce qu'on ne voit pas n'a pas d'étiquette. */
  const dedans = (a: Ancre) => a.x >= 0 && a.y >= 0 && a.x <= taille.l && a.y <= taille.h;
  const borne = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
  const etiquettes = $derived.by(() => {
    const f = v?.boucliers?.faces ?? [];
    if (!pret || !ancres.length || !taille.l) return [];
    const cx = taille.l / 2, cy = taille.h / 2;
    if (f.length === 1) {
      const haut = ancres.reduce((m, a) => (a.y < m.y ? a : m), ancres[0]);
      return [{ nom: 'Bouclier', part: f[0], ax: haut.x, ay: haut.y, x: borne(haut.x + 60, 8, taille.l - LARGEUR - 8), y: borne(haut.y - 58, 4, taille.h - 48), bout: borne(haut.x + 60, 8, taille.l - LARGEUR - 8), by: borne(haut.y - 58, 4, taille.h - 48) + 22, gauche: false }];
    }
    return f.slice(0, 4).map((part, i) => {
      const a = ancres[i];
      if (!a || !dedans(a)) return null;
      const droite = a.x >= cx, haut = a.y < cy;
      const x = borne(a.x + (droite ? 40 : -40 - LARGEUR), 8, taille.l - LARGEUR - 8);
      const y = borne(a.y + (haut ? -64 : 30), 4, taille.h - 48);
      // Le trait rejoint le montant de l'étiquette ; si le bord l'a repoussée sur son ancre, il rejoint le coin le plus proche au lieu de barrer le texte.
      const bout = droite ? x : x + LARGEUR;
      const serre = droite ? bout < a.x + 12 : bout > a.x - 12;
      return { nom: FACES[i].nom, part, ax: a.x, ay: a.y, x, y, bout, by: serre ? (haut ? y + 44 : y) : y + 22, gauche: !droite };
    }).filter((e) => e != null);
  });

  const missile = $derived(etat.alarmes?.misl === 'majeur');
  const TAILLE_PANNE = { l: 152, h: 42 };
  const etiquettesPannes = $derived.by(() => {
    if (!pret || !taille.l) return [];
    const points = enPanne.flatMap((p) => { const a = ancresPannes.get(p.systeme); return a && dedans(a) ? [{ cle: p.systeme, ...a }] : []; });
    const faces = etiquettes.map((e) => ({ x: e.x, y: e.y, l: LARGEUR, h: 46 }));
    // Le bandeau du haut (saut, missile) garde sa place.
    const prises = missile || q?.etat === 'voyage' || q?.etat === 'alignement' ? [...faces, { x: taille.l / 2 - 280, y: 0, l: 560, h: 60 }] : faces;
    return placer(points, taille, TAILLE_PANNE, { occupees: prises, traits: etiquettes, modele: emprise, partout: true })
      .map((e) => ({ ...e, panne: enPanne.find((p) => p.systeme === e.cle)! }));
  });
  const tonPanne = (g: number) => (g === 3 ? 'danger' : g ? 'attention' : 'neutre');

  const MODES = { nav: 'NAV', scm: 'SCM', furtif: 'Furtif' } as const;
  const TRAIN = { rentre: 'Train rentré', sortie: 'Train en sortie', sorti: 'Train sorti', rentree: 'Train en rentrée' } as const;
  chargerTenue();
  const conseil = $derived(conseilCopilote(etat, alerteTenue()));
  const faible = $derived(faceFaible(v?.boucliers ?? null));
  const coupes = $derived(boucliersCoupes(v));
  const tonFace = (part: number) => (coupes ? 'neutre' : tonNiveau(part));
  const ICONE_TON: Record<string, NomIcone> = { danger: 'alerte', attention: 'alerte', info: 'copilote', ok: 'copilote', neutre: 'copilote' };
  const pc = (x: number) => Math.round(x * 100);
</script>

<section class={{ scene: true, missile }} aria-label="Vaisseau et boucliers">
  <header>
    <div class="identite">
      {#if v}
        <strong>{entree?.nom ?? v.nom}</strong>
        {#if v.constructeur && !(entree?.nom ?? v.nom).toLowerCase().startsWith(v.constructeur.toLowerCase())}<span>{v.constructeur}</span>{/if}
      {:else}
        <strong>{muet?.nom ?? 'Pas de vaisseau'}</strong>{#if muet?.role}<span>{muet.role}</span>{/if}
      {/if}
    </div>
    {#if v}
      <div class="etats">
        {#if v.modeMaitre}<span class="c-etiq actif">{MODES[v.modeMaitre]}</span>{/if}
        {#if vol}
          <span class="c-etiq">{vol.atterri ? 'Posé' : 'En vol'}</span>
          {#if vol.train}<span class={['c-etiq', { attention: vol.train !== 'rentre' && !vol.atterri }]}>{TRAIN[vol.train]}</span>{/if}
          {#if vol.croisiere}<span class="c-etiq actif">Croisière</span>{/if}
          {#if vol.decouple}<span class="c-etiq attention">Découplé</span>{/if}
        {/if}
        {#if v.portes}<span class={['c-etiq', { attention: v.portes.ouvertes }]}>{v.portes.ouvertes ? 'Portes ouvertes' : v.portes.verrouillees ? 'Portes verrouillées' : 'Portes fermées'}</span>{/if}
      </div>
    {/if}
  </header>

  <div class="espace">
    <div bind:this={toile} class={{ toile: true, cache: sansModele || !v || !pret }} title="Glisse pour tourner, molette pour rapprocher, double clic pour revenir"></div>
    {#if etiquettesPannes.length}
      <svg class="rappels" viewBox="0 0 {taille.l} {taille.h}" aria-hidden="true">
        {#each etiquettesPannes as e (e.cle)}
          <line class={tonPanne(e.panne.gravite)} x1={e.ax} y1={e.ay} x2={e.bout} y2={e.y + e.h / 2} />
          <circle class={tonPanne(e.panne.gravite)} cx={e.ax} cy={e.ay} r="3" />
        {/each}
      </svg>
      <div role="status">
        {#each etiquettesPannes as e (e.cle)}
          <div class={['face', 'panne', tonPanne(e.panne.gravite), { gauche: e.gauche }]} style:left="{e.x}px" style:top="{e.y}px">
            <b>{e.panne.nom}</b>
            <span>{e.panne.mot}</span>
          </div>
        {/each}
      </div>
    {/if}
    {#if etiquettes.length}
      <svg class="rappels" viewBox="0 0 {taille.l} {taille.h}" aria-hidden="true">
        {#each etiquettes as e (e.nom)}
          <line class={tonFace(e.part)} x1={e.ax} y1={e.ay} x2={e.bout} y2={e.by} />
          <circle class={tonFace(e.part)} cx={e.ax} cy={e.ay} r="3" />
        {/each}
      </svg>
      {#each etiquettes as e (e.nom)}
        <div class={['face', tonFace(e.part), { gauche: e.gauche }]} style:left="{e.x}px" style:top="{e.y}px">
          <span class="c-legende">{e.nom}</span>
          {#if coupes}<span class="c-mot">Coupé</span>{:else}<span class="c-n3">{pc(e.part)}<span class="c-unite">%</span></span>{/if}
        </div>
      {/each}
    {/if}

    {#if missile}
      <div class="bandeau danger" role="alert">
        <Icone nom="missile" taille={20} />
        <div><b>Missile en approche</b><span>Largue des leurres</span></div>
      </div>
    {:else if q && (q.etat === 'voyage' || q.etat === 'alignement')}
      <div class="bandeau" role="status">
        <Icone nom="quantum" taille={20} />
        <div>
          <b>{q.etat === 'voyage' ? 'Saut quantique' : 'Alignement du saut'}{q.destination ? ` vers ${q.destination}` : ''}</b>
          <span>
            {#if q.etat === 'voyage'}
              {q.distanceM != null ? formatDistance(q.distanceM) : ''}{q.distanceM != null && q.etaS != null ? ', ' : ''}{q.etaS != null ? `arrivée dans ${formatDuree(q.etaS)}` : ''}
            {:else if q.calibrage != null}Calibrage {pc(q.calibrage)} %{:else}Garde le cap sur le repère{/if}
          </span>
        </div>
        {#if q.etat === 'alignement' && q.calibrage != null}<div class="c-barre avance" style:--p={pc(q.calibrage)}><i></i></div>{/if}
      </div>
    {/if}

    {#if !v}
      <div class="vide">
        <Icone nom="vaisseau" taille={34} />
        <b>{muet ? 'Au sol' : 'Monte à bord'}</b>
        <span>{muet ? NON_TRANSMIS : "L'hologramme du vaisseau, ses boucliers et ses états s'affichent ici dès que tu es aux commandes."}</span>
      </div>
    {:else if sansModele}
      <div class="vide">
        {#if v.coque != null}<span class="c-n1 c-ton-{tonNiveau(v.coque)}">{pc(v.coque)}<span class="c-unite">% de coque</span></span>{/if}
        {#if coupes}<span class="c-mot">Boucliers coupés</span>{:else if faible}<span class="c-mot c-ton-{tonNiveau(faible.part)}">{faible.adjectif ? `Bouclier ${faible.adjectif}` : 'Boucliers'} à {pc(faible.part)} %</span>{/if}
        {#if donnees?.en_cours}
          <b class="generation"><i aria-hidden="true"></i>Génération de l'hologramme…</b>
          <span>Une dizaine de secondes, la première fois que tu montes dans un {nom}.</span>
        {:else if donnees?.echec}
          <span>L'hologramme du {nom} n'a pas pu être généré : {donnees.echec}</span>
        {:else}
          <span>{index ? `Pas encore d'hologramme pour le ${nom}. Il se génère depuis ton jeu à la montée à bord.` : "Aucun hologramme sur ce PC pour l'instant."}</span>
          {#if v.classe}<button type="button" onclick={fabriquer}>Le fabriquer</button>{/if}
          {#if refus}<span class="c-ton-attention" role="alert">{refus}</span>{/if}
        {/if}
      </div>
    {:else if message}
      <div class="vide"><span>{message}</span></div>
    {/if}
  </div>

  {#if conseil}
    <div class={['conseil', conseil.ton]} role="status">
      <Icone nom={ICONE_TON[conseil.ton]} taille={20} />
      <div><span class="c-mot">Copilote</span><b>{conseil.titre}</b></div>
      <p>{conseil.texte}</p>
    </div>
  {/if}
</section>

<style>
  .scene { position: relative; display: flex; flex-direction: column; gap: var(--e-2); height: 100%; min-height: 420px; min-width: 0; }
  /* Détaché dans une petite fenêtre : tout tient sans défiler. */
  :global(main.panneau) > .scene { min-height: 300px; }
  header { display: flex; align-items: flex-start; justify-content: space-between; gap: var(--e-3); padding: 2px 4px 0; min-height: 48px; }
  .identite { flex: none; display: flex; flex-direction: column; gap: 3px; max-width: 60%; white-space: nowrap; }
  .identite strong { font-size: 1.625rem; font-stretch: var(--etroit); font-weight: 600; line-height: 1.1; color: var(--c-texte-fort); overflow: hidden; text-overflow: ellipsis; }
  .identite span { font-size: var(--t-mini); letter-spacing: var(--capitales); text-transform: uppercase; color: var(--c-texte-doux); }
  .etats { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 6px; min-width: 0; }

  .espace { position: relative; flex: 1; min-height: 0; }
  .toile { position: absolute; inset: 0; cursor: grab; }
  .toile:active { cursor: grabbing; }
  .toile.cache { visibility: hidden; }
  .rappels { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
  .rappels line { stroke: rgba(var(--rvb-accent), 0.4); stroke-width: 1; }
  .rappels circle { fill: var(--c-accent); }
  .rappels line.attention { stroke: rgba(255, 195, 90, 0.75); }
  .rappels circle.attention { fill: var(--c-attention); }
  .rappels line.danger { stroke: rgba(255, 107, 132, 0.8); }
  .rappels circle.danger { fill: var(--c-danger); }
  .face { position: absolute; width: 112px; display: flex; flex-direction: column; gap: 2px; padding-left: 9px; border-left: 2px solid rgba(var(--rvb-accent), 0.5); background: linear-gradient(90deg, rgba(6, 10, 21, 0.72), transparent); pointer-events: none; }
  .face.gauche { padding: 0 9px 0 0; border-left: 0; border-right: 2px solid rgba(var(--rvb-accent), 0.5); background: linear-gradient(270deg, rgba(6, 10, 21, 0.72), transparent); text-align: right; align-items: flex-end; }
  .face.neutre { border-color: var(--c-trait-fort, rgba(140, 185, 255, 0.3)); }
  .rappels line.neutre { stroke: rgba(140, 185, 255, 0.25); }
  .rappels circle.neutre { fill: var(--c-texte-discret); }
  .face.attention { border-color: var(--c-attention); }
  .face.attention .c-n3 { color: var(--c-attention); }
  .face.danger { border-color: var(--c-danger); }
  .face.danger .c-n3 { color: var(--c-danger); }

  /* Un système en panne : même étiquette que les faces du bouclier, son nom d'abord. */
  .panne { width: 152px; min-height: 42px; gap: 0; justify-content: center; background: rgba(6, 10, 21, 0.78); }
  .panne.gauche { background: rgba(6, 10, 21, 0.78); }
  .panne b { font-size: var(--t-petit); font-weight: 600; line-height: 1.15; color: var(--c-texte-fort); }
  .panne span { font-size: var(--t-mini); color: var(--c-texte-doux); }
  .panne.attention span { color: var(--c-attention); }
  .panne.danger span { color: var(--c-danger); }

  .bandeau { position: absolute; left: 50%; top: 6px; transform: translateX(-50%); width: min(560px, 92%); min-height: 52px; display: grid; grid-template-columns: auto 1fr auto; align-items: center; gap: 0 12px; padding: 8px 16px; border-radius: var(--r-grand); border: 1px solid rgba(var(--rvb-accent), 0.5); background: rgba(10, 24, 44, 0.9); color: var(--c-accent); }
  .bandeau > div:first-of-type { display: flex; flex-direction: column; min-width: 0; }
  .bandeau b { font-size: var(--t-corps); font-weight: 600; color: var(--c-texte-fort); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .bandeau span { font-size: var(--t-mini); color: var(--c-texte-doux); }
  .bandeau .avance { width: 120px; }
  .bandeau.danger { border-color: var(--c-danger); background: rgba(74, 14, 30, 0.92); color: var(--c-danger); }
  .bandeau.danger span { color: var(--c-danger-texte); }

  .vide { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: var(--e-2); text-align: center; color: var(--c-texte-doux); }
  .vide > :global(svg) { color: var(--c-accent); opacity: 0.8; }
  .vide b { font-size: var(--t-fort); font-stretch: var(--etroit); font-weight: 600; color: var(--c-texte-fort); }
  .vide > span:not(.c-n1):not(.c-mot) { max-width: 46ch; font-size: var(--t-petit); }
  .generation { display: inline-flex; align-items: center; gap: 10px; margin-top: var(--e-2); font-size: var(--t-corps) !important; color: var(--c-accent-texte) !important; }
  .generation i { width: 14px; height: 14px; border-radius: 50%; border: 2px solid rgba(var(--rvb-accent), 0.3); border-top-color: var(--c-accent); animation: tourne 900ms linear infinite; }
  @keyframes tourne { to { transform: rotate(360deg); } }

  .conseil { display: grid; grid-template-columns: auto auto 1fr; align-items: center; gap: 0 14px; min-height: 62px; padding: 8px 18px 8px 16px; border-radius: var(--r-grand); border: 1px solid var(--c-trait); border-left: 3px solid var(--c-accent); background: linear-gradient(90deg, rgba(22, 36, 62, 0.9), rgba(12, 21, 38, 0.72)); color: var(--c-accent); }
  .conseil > div { display: flex; flex-direction: column; gap: 2px; white-space: nowrap; }
  .conseil b { font-size: 1.0625rem; font-weight: 600; color: var(--c-texte-fort); }
  .conseil p { margin: 0; justify-self: end; text-align: right; font-size: var(--t-petit); color: var(--c-texte); }
  .conseil.ok { border-left-color: var(--c-ok); color: var(--c-ok); }
  .conseil.attention { border-left-color: var(--c-attention); color: var(--c-attention); }
  .conseil.danger { border-left-color: var(--c-danger); color: var(--c-danger); background: linear-gradient(90deg, rgba(74, 14, 30, 0.9), rgba(40, 12, 22, 0.72)); }
</style>
