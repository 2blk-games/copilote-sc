// Réglages graphiques : ce que ce PC peut tenir, ce qui limite ses images par seconde, et si un
// changement a servi. Aucune valeur du jeu ici : tout vient du paquet du patch.

export type Valeurs = Record<string, number>;
export interface Reglage {
  /** Nom de l'attribut dans attributes.xml. */
  id: string;
  nom: string;
  nom_jeu: string;
  type: 'niveau' | 'bascule';
  niveaux: number[];
  defaut: number;
  charge: ('carte' | 'processeur' | 'memoire')[];
  effet: string;
}
export interface Palier { vram_min_mo: number; textures: number; sol: number; ecart: number; plafond: number }
export interface Objectif { id: string; nom: string; phrase: string; niveaux: Valeurs }
export interface OutilExterne { id: string; nom: string; marques: string[]; /** Motifs sur le nom de la carte ; absent : toutes les cartes de la marque. */ cartes?: string[]; etapes: string[]; /** Les étapes quand l'écran ne suit pas la cadence du jeu. */ etapes_ecran_fixe?: string[]; pourquoi: string; reserve: string; source: string; lu_le: string; confiance: string }
export interface PaquetGraphismes {
  version_jeu: string;
  constructions: string[];
  niveaux: Record<string, string>;
  noms_niveaux_particuliers: Record<string, Record<string, string>>;
  reglages: Reglage[];
  vram_textures: { mo: Record<string, number> };
  paliers: { liste: Palier[] };
  objectifs: { liste: Objectif[] };
  outils: OutilExterne[];
  reshade: { site: string; source: string; version_conseillee: string; telechargement: string; version_du_site: string; versions_a_eviter: string[]; prereglage: { nom: string } };
}

/** Ce que le jeu a trouvé dans le PC, lu dans le Game.log. */
export interface Materiel {
  processeur: string | null; coeursLogiques: number | null; memoireMo: number | null;
  carte: string | null; vramMo: number | null; meilleureCarte?: string | null; pilote: string | null; vulkan: boolean;
  largeur: number | null; hauteur: number | null; hz: number | null; modeFenetre: string | null;
  rendu: [number, number] | null; hdr: boolean | null; dlssDisponible: boolean; dlssDemarre: boolean;
}
/** Le bilan que le jeu écrit en quittant l'univers. */
export interface Bilan {
  tsMs: number; version: string | null; images: number; dureeS: number;
  imagesS: number; imageMs: number; principalMs: number; carteMs: number | null;
  tranches: number[]; memoireMaxMo: number | null;
}
/** Une seconde de jeu, reçue par la télémétrie. */
export interface Mesure {
  imagesS: number; imageMs: number; principalMs: number; renduMs: number; carteMs: number | null;
  vramMo: number | null; vramBudgetMo: number | null; pingMs: number | null; serveurS: number | null;
}
/** Une minute de jeu gardée, avec l'empreinte des réglages du moment. */
export interface Minute {
  imagesS: number; imagesSBas: number; principalMs: number; renduMs: number; carteMs: number | null;
  vramMo: number | null; vramBudgetMo: number | null; serveurS: number | null;
  lieu: string | null; secondes: number; profil: string | null;
}
export interface Gardee<T> { tsMs: number; versionJeu: string | null; donnees: T }

const REGLAGE_MESURES = 'GameTelemetryDebugInfo';
const TEXTURES = 'SysSpec_TextureQuality';
const SOL = 'SysSpec_TextureGround';

/** Les valeurs du fichier, complétées par celles d'origine quand le fichier n'en dit rien. */
export function completer(paquet: PaquetGraphismes, lues: Valeurs): Valeurs {
  return Object.fromEntries(paquet.reglages.map((r) => [r.id, Number.isFinite(lues[r.id]) ? lues[r.id] : r.defaut]));
}
/** Ce qu'il faut écrire pour passer de `avant` à `apres`. */
export const changements = (avant: Valeurs, apres: Valeurs): Valeurs =>
  Object.fromEntries(Object.entries(apres).filter(([id, v]) => avant[id] !== v));

export function nomNiveau(paquet: PaquetGraphismes, r: Reglage, v: number): string {
  if (r.type === 'bascule') return v ? 'Activé' : 'Coupé';
  return paquet.noms_niveaux_particuliers[r.id]?.[v] ?? paquet.niveaux[v] ?? String(v);
}

/** Le palier de la carte ; sans mémoire connue, le plus prudent. */
export function palier(paquet: PaquetGraphismes, vramMo: number | null): Palier {
  const l = paquet.paliers.liste;
  return l.filter((p) => (vramMo ?? 0) >= p.vram_min_mo).at(-1) ?? l[0];
}

/** Les niveaux conseillés pour un objectif, bornés par la mémoire vidéo. Ne touche pas aux affaires de goût ni à VSync. */
export function conseil(paquet: PaquetGraphismes, objectif: Objectif, vramMo: number | null): Valeurs {
  const p = palier(paquet, vramMo);
  const v: Valeurs = { [TEXTURES]: p.textures, [SOL]: p.sol };
  for (const [id, niveau] of Object.entries(objectif.niveaux)) {
    const permis = paquet.reglages.find((r) => r.id === id)?.niveaux ?? [];
    const voulu = Math.min(niveau + p.ecart, p.plafond);
    v[id] = permis.filter((n) => n <= voulu).at(-1) ?? permis[0];
  }
  return v;
}

/** L'objectif déjà en place, s'il y en a un. */
export const objectifEnPlace = (paquet: PaquetGraphismes, valeurs: Valeurs, vramMo: number | null) =>
  paquet.objectifs.liste.find((o) => !Object.keys(changements(valeurs, { ...valeurs, ...conseil(paquet, o, vramMo) })).length) ?? null;

/** Bornes hautes des tranches d'un bilan, en ms ; la dernière n'en a pas. */
const BORNES = [16, 20, 25, 30, 35, 40, 45, 50];
/** Une image qui tombe si près d'une borne peut être comptée d'un côté ou de l'autre. */
const FLOU_MS = 0.4;

/**
 * Avec VSync, une image attend le prochain rafraîchissement : les durées tombent sur des multiples (6,9 ; 13,9 ;
 * 20,8 ms à 144 Hz) et les tranches entre deux restent vides. `null` : l'écran est trop rapide pour que cela se voie.
 */
export function paliersVsync(tranches: number[], hz: number): boolean | null {
  const pas = 1000 / hz;
  const visees = new Set<number>();
  for (let t = pas; t < 60; t += pas) for (const d of [-FLOU_MS, FLOU_MS]) {
    const i = BORNES.findIndex((b) => t + d < b);
    visees.add(i < 0 ? BORNES.length : i);
  }
  // Seules les tranches entre deux multiples et sous 40 ms parlent : au-delà, il n'y a presque jamais d'images.
  const vides = [0, 1, 2, 3, 4, 5].filter((i) => !visees.has(i));
  if (!vides.length) return null;
  const pleines = [...visees].filter((i) => tranches[i] >= 10);
  return pleines.length >= 2 && vides.every((i) => tranches[i] < 2);
}

/** Un seul bilan pour la version la plus récente, chaque partie comptant selon sa durée. */
export function resumer(bilans: Bilan[]): Bilan | null {
  const dernier = bilans[0];
  if (!dernier) return null;
  const l = bilans.filter((b) => b.version === dernier.version);
  const moyenne = (lire: (b: Bilan) => number | null) => {
    const avec = l.filter((b) => lire(b) !== null);
    const poids = avec.reduce((s, b) => s + b.dureeS, 0);
    return poids ? avec.reduce((s, b) => s + lire(b)! * b.dureeS, 0) / poids : null;
  };
  const imageMs = moyenne((b) => b.imageMs)!;
  return {
    ...dernier, imageMs, imagesS: 1000 / imageMs, principalMs: moyenne((b) => b.principalMs)!, carteMs: moyenne((b) => b.carteMs),
    images: l.reduce((s, b) => s + b.images, 0), dureeS: l.reduce((s, b) => s + b.dureeS, 0),
    tranches: dernier.tranches.map((_, i) => moyenne((b) => b.tranches[i])!),
    memoireMaxMo: Math.max(...l.map((b) => b.memoireMaxMo ?? 0)) || null,
  };
}

/** `memoire` : la mémoire vidéo déborde ; `vsync` : VSync fait attendre ; `processeur` ou `carte` : lui seul prend tout le temps d'une image. */
export type Limite = 'memoire' | 'vsync' | 'processeur' | 'carte' | 'inconnu';
/** Part du temps d'une image à partir de laquelle un composant est tenu pour responsable. */
const PART_LIMITANTE = 0.85;

export function limite(b: Pick<Bilan, 'imageMs' | 'principalMs' | 'carteMs'> & { tranches?: number[] }, o: { hz: number | null; vsync: boolean; vramMo?: number | null; vramBudgetMo?: number | null }): Limite {
  if (o.vramMo && o.vramBudgetMo && o.vramMo > o.vramBudgetMo * 0.97) return 'memoire';
  const processeur = b.principalMs / b.imageMs, carte = (b.carteMs ?? 0) / b.imageMs;
  if (Math.max(processeur, carte) >= PART_LIMITANTE) return processeur >= carte ? 'processeur' : 'carte';
  if (o.vsync && o.hz && b.tranches && paliersVsync(b.tranches, o.hz)) return 'vsync';
  return 'inconnu';
}

/** Sous cette cadence, mieux vaut des images déchirées qu'un jeu bridé. */
const PALIER_MIN = 45;

/**
 * Une limite d'images que le PC tient presque toujours. Un écran à cadence variable la veut un peu sous sa
 * fréquence ; un écran fixe veut un diviseur exact de celle-ci (72 à 144 Hz), et `null` s'il n'y en a pas de jouable.
 */
export function plafondConseille(b: Pick<Bilan, 'principalMs' | 'carteMs'>, hz: number, variable: boolean | null = null): number | null {
  const possible = 1000 / Math.max(b.principalMs, b.carteMs ?? 0);
  if (variable === false) {
    const palier = Math.round(hz) / Math.max(1, Math.ceil(hz / (0.9 * possible)));
    return palier >= PALIER_MIN ? Math.floor(palier) : null;
  }
  return Math.max(30, Math.min(Math.round(hz) - 3, Math.round((0.9 * possible) / 5) * 5));
}

export interface Constat {
  id: string;
  ton: 'attention' | 'info';
  titre: string;
  texte: string;
  /** Ce qu'un clic peut écrire pour y répondre. */
  correction?: { nom: string; valeurs: Valeurs };
  /** L'aide pas à pas qui va avec, dans « Aller plus loin ». */
  outil?: string;
}
const nombre = (x: number) => x.toLocaleString('fr-FR', { maximumFractionDigits: 1 });
export const marque = (carte: string | null) => (/nvidia|geforce/i.test(carte ?? '') ? 'nvidia' : /amd|radeon/i.test(carte ?? '') ? 'amd' : /intel|\barc\b/i.test(carte ?? '') ? 'intel' : 'autre');

/** Les aides qui valent pour cette carte, et pas seulement pour sa marque : une GTX n'a pas DLSS. */
export function outilsPour(paquet: PaquetGraphismes, carte: string | null): OutilExterne[] {
  if (!carte) return [];
  const nom = carte.replace(/\((R|TM)\)/gi, '').replace(/\s+/g, ' ');
  return paquet.outils.filter((o) => o.marques.includes(marque(carte)) && (!o.cartes || o.cartes.some((c) => new RegExp(c, 'i').test(nom))));
}

/** Ce que le joueur a dit une fois pour toutes, gardé sur son PC. */
export interface Choix {
  /** Son écran suit la cadence du jeu (G-SYNC, FreeSync) ; `null` : il ne sait pas. */
  ecranVariable: boolean | null;
  /** Conseils qu'il ne veut plus voir. */
  masques: string[];
  /** Les réglages qu'il a lui-même enregistrés depuis l'app. */
  voulus: Valeurs;
}
export const CHOIX_VIDES: Choix = { ecranVariable: null, masques: [], voulus: {} };

/** Relit des choix gardés ; ce qui est abîmé revient à l'origine. */
export function lireChoix(brut: unknown): Choix {
  const b = (brut && typeof brut === 'object' ? brut : {}) as Partial<Choix>;
  return {
    ecranVariable: typeof b.ecranVariable === 'boolean' ? b.ecranVariable : null,
    masques: Array.isArray(b.masques) ? b.masques.filter((m) => typeof m === 'string') : [],
    voulus: b.voulus && typeof b.voulus === 'object' ? Object.fromEntries(Object.entries(b.voulus).filter(([, v]) => Number.isInteger(v))) : {},
  };
}

/** Ses réglages que le jeu ou une mise à jour a changés depuis. « Choisi par le jeu » (-1) n'est pas un choix à défendre. */
export const ecartsVoulus = (paquet: PaquetGraphismes, voulus: Valeurs, enPlace: Valeurs): Valeurs =>
  changements(enPlace, Object.fromEntries(Object.entries(voulus).filter(([id, v]) => v !== -1 && paquet.reglages.some((r) => r.id === id))));

export function diagnostiquer(paquet: PaquetGraphismes, valeurs: Valeurs, m: Materiel | null, bilans: Bilan[], recente?: Pick<Minute, 'vramMo' | 'vramBudgetMo'> | null, choix: Choix = CHOIX_VIDES): { limite: Limite; plafond: number | null; bilan: Bilan | null; constats: Constat[]; masques: number } {
  const c: Constat[] = [];
  const b = resumer(bilans);
  const hz = m?.hz ?? null;
  const quoi: Limite = b ? limite(b, { hz, vsync: valeurs.VSync === 1, ...recente }) : 'inconnu';
  const plafond = b && hz ? plafondConseille(b, hz, choix.ecranVariable) : null;
  const p = palier(paquet, m?.vramMo ?? null);

  if (m?.meilleureCarte) c.push({ id: 'petite-puce', ton: 'attention', titre: 'Le jeu n\'utilise pas ta meilleure carte graphique', texte: `Il tourne sur ${m.carte}, alors que ce PC a aussi ${m.meilleureCarte}. Dans Windows : Paramètres, Système, Affichage, Graphiques, ajoute StarCitizen.exe et choisis « Performances élevées ».` });
  if (quoi === 'memoire') c.push({ id: 'memoire', ton: 'attention', titre: 'La mémoire de ta carte graphique est pleine', texte: 'Le jeu échange sans cesse des textures avec la mémoire du PC et saccade. Baisse d\'abord la qualité des textures.', correction: valeurs[TEXTURES] > 1 ? { nom: 'Baisser les textures d\'un cran', valeurs: { [TEXTURES]: valeurs[TEXTURES] - 1 } } : undefined });
  if (quoi === 'vsync' && choix.ecranVariable === false) c.push({
    id: 'vsync', ton: 'info', titre: 'VSync retient tes images par seconde',
    texte: plafond
      ? `Ton écran ne suit pas la cadence du jeu : sans VSync, l'image se déchirerait. Garde-la et limite le jeu à ${plafond} images par seconde depuis le pilote de la carte graphique, un diviseur exact de tes ${Math.round(hz!)} Hz. La cadence sera plus régulière, pas plus haute.`
      : `Ton PC ne tient pas un palier confortable de ton écran à ${Math.round(hz!)} Hz. Baisse quelques niveaux, ou coupe VSync si les images déchirées ne te gênent pas.`,
    correction: plafond ? undefined : { nom: 'Couper VSync', valeurs: { VSync: 0 } }, outil: 'cadence',
  });
  else if (quoi === 'vsync') c.push({
    id: 'vsync', ton: 'attention', titre: 'VSync retient tes images par seconde',
    texte: `Une image prend ${nombre(b!.principalMs)} ms au processeur${b!.carteMs ? ` et ${nombre(b!.carteMs)} ms à la carte graphique` : ''}, mais sort toutes les ${nombre(b!.imageMs)} ms : le jeu attend l'écran, qui à ${Math.round(hz!)} Hz n'accepte que ${Math.round(hz!)}, ${Math.round(hz! / 2)} ou ${Math.round(hz! / 3)} images par seconde. Coupe VSync dans le jeu et limite plutôt à ${plafond} depuis le pilote de la carte graphique, s'il le permet. Déduit de tes journaux : un essai avant et après le confirmera.`,
    correction: { nom: 'Couper VSync', valeurs: { VSync: 0 } }, outil: 'cadence',
  });
  if (quoi === 'processeur') c.push({ id: 'processeur', ton: 'info', titre: 'Ton processeur donne la cadence', texte: `Il prend ${nombre(b!.principalMs)} ms des ${nombre(b!.imageMs)} ms d'une image. Baisser les réglages graphiques ne changera presque rien : autant garder une belle image.${plafond ? ` Une limite à ${plafond} images par seconde rendra le jeu plus régulier.` : ''}` });
  if (quoi === 'carte') c.push({ id: 'carte', ton: 'info', titre: 'Ta carte graphique donne la cadence', texte: `Elle prend ${nombre(b!.carteMs!)} ms des ${nombre(b!.imageMs)} ms d'une image. Baisser les nuages, le brouillard et les ombres fera gagner des images par seconde.` });
  if (quoi !== 'memoire' && m?.vramMo && !m.meilleureCarte && valeurs[TEXTURES] > p.textures) c.push({
    id: 'textures', ton: 'attention', titre: 'Textures trop hautes pour ta carte',
    texte: `Elles réservent environ ${nombre((paquet.vram_textures.mo[valeurs[TEXTURES]] ?? 0) / 1000)} Go sur les ${nombre(m.vramMo / 1024)} Go de ta carte, que le jeu partage avec tout le reste.`,
    correction: { nom: `Passer en ${paquet.niveaux[p.textures]}`, valeurs: { [TEXTURES]: p.textures } },
  });
  if (m?.dlssDisponible && !m.dlssDemarre && marque(m.carte) === 'nvidia') c.push({ id: 'dlss', ton: 'info', titre: 'DLSS n\'a pas démarré dans ta dernière partie', texte: 'Le jeu le dit disponible sur ta carte. CIG le conseille sur les cartes NVIDIA. L\'image est en général plus nette qu\'avec l\'agrandissement du jeu, à essayer.', outil: 'dlss' });
  if (valeurs[REGLAGE_MESURES] === 0) c.push({ id: 'mesures', ton: 'info', titre: 'Le jeu n\'envoie pas ses performances', texte: 'Allume cette option du jeu pour mesurer ta partie seconde par seconde. Les mesures restent sur ton PC.', correction: { nom: 'L\'allumer', valeurs: { [REGLAGE_MESURES]: 1 } } });
  const visibles = c.filter((x) => !choix.masques.includes(x.id));
  return { limite: quoi, plafond, bilan: b, constats: visibles, masques: c.length - visibles.length };
}

/** Sans mesure, le point de départ ; quand la carte peine ou a peu de mémoire, le profil le plus léger. */
export const objectifConseille = (paquet: PaquetGraphismes, l: Limite, vramMo: number | null) =>
  (l === 'carte' || l === 'memoire' || palier(paquet, vramMo) === paquet.paliers.liste[0] ? 'fluide' : 'equilibre');

// ─── Essais avant et après ────────────────────────────────────────────────────

/** Le temps de revenir au jeu et de laisser l'image se poser, puis deux minutes de mesure. */
export const ATTENTE_S = 10;
export const DUREE_S = 120;
/** En dessous, il manque trop de secondes (menu ouvert, jeu quitté) pour conclure. */
const SECONDES_MIN = 90;

export interface Essai {
  nom: string; imagesS: number; imagesSBas: number; ecart: number; principalMs: number; carteMs: number | null;
  vramMo: number | null; serveurS: number | null; lieu: string | null; secondes: number; reglages: Valeurs;
}
const moyenne = (l: number[]) => l.reduce((s, x) => s + x, 0) / l.length;
const arrondi = (x: number) => Math.round(x * 10) / 10;
const moyenneOu = (l: (number | null)[]) => { const v = l.filter((x) => x !== null); return v.length ? arrondi(moyenne(v)) : null; };

/** `null` : pas assez de mesures. */
export function faireEssai(mesures: Mesure[], infos: Pick<Essai, 'nom' | 'lieu' | 'reglages'>): Essai | null {
  if (mesures.length < SECONDES_MIN) return null;
  const images = mesures.map((m) => m.imagesS).sort((a, b) => a - b);
  const moy = moyenne(images);
  return {
    ...infos, secondes: images.length, imagesS: arrondi(moy), imagesSBas: arrondi(images[Math.floor(images.length / 20)]),
    ecart: arrondi(Math.sqrt(moyenne(images.map((x) => (x - moy) ** 2)))),
    principalMs: arrondi(moyenne(mesures.map((m) => m.principalMs))), carteMs: moyenneOu(mesures.map((m) => m.carteMs)),
    vramMo: Math.max(...mesures.map((m) => m.vramMo ?? 0)) || null, serveurS: moyenneOu(mesures.map((m) => m.serveurS)),
  };
}

/** Deux secondes voisines se ressemblent : on ne compte qu'une mesure sur cinq comme nouvelle. */
const INDEPENDANTES = 5;
/** En dessous, l'écart ne se voit pas en jouant. */
const GAIN_MIN = 3;

export interface Comparaison { verdict: 'mieux' | 'moins' | 'pareil'; gain: number; seuil: number; prudence: string[] }
export function comparer(avant: Essai, apres: Essai): Comparaison {
  const erreur = Math.sqrt((avant.ecart ** 2 / avant.secondes + apres.ecart ** 2 / apres.secondes) * INDEPENDANTES);
  const gain = arrondi((apres.imagesS / avant.imagesS - 1) * 100);
  const seuil = arrondi(Math.max(GAIN_MIN, (200 * erreur) / avant.imagesS));
  const prudence: string[] = [];
  if (avant.lieu !== apres.lieu) prudence.push('Les deux essais n\'ont pas été faits au même endroit.');
  if (avant.serveurS && apres.serveurS && Math.abs(apres.serveurS / avant.serveurS - 1) > 0.25) prudence.push('Le serveur n\'allait pas à la même vitesse : refais l\'essai si tu peux.');
  return { verdict: Math.abs(gain) < seuil ? 'pareil' : gain > 0 ? 'mieux' : 'moins', gain, seuil, prudence };
}

// ─── Mesures gardées, par version et par lieu ─────────────────────────────────

export interface Groupe { version: string | null; profil: string | null; lieu: string | null; minutes: number; imagesS: number; imagesSBas: number; principalMs: number; carteMs: number | null; vramMo: number | null }
/** Moins de trois minutes au même endroit : trop peu pour un chiffre. */
const MINUTES_MIN = 3;

/** Du plus récent au plus ancien ; dans une version, les lieux où tu as le plus joué d'abord. */
export function regrouper(minutes: Gardee<Minute>[]): Groupe[] {
  const g = new Map<string, Gardee<Minute>[]>();
  for (const m of minutes) {
    const cle = JSON.stringify([m.versionJeu, m.donnees.profil, m.donnees.lieu]);
    g.set(cle, [...(g.get(cle) ?? []), m]);
  }
  const ordre = [...new Set(minutes.map((m) => m.versionJeu))];
  return [...g.values()].filter((l) => l.length >= MINUTES_MIN).map((l) => {
    const d = l.map((m) => m.donnees);
    return {
      version: l[0].versionJeu, profil: d[0].profil, lieu: d[0].lieu, minutes: l.length,
      imagesS: arrondi(moyenne(d.map((x) => x.imagesS))), imagesSBas: arrondi(moyenne(d.map((x) => x.imagesSBas))),
      principalMs: arrondi(moyenne(d.map((x) => x.principalMs))), carteMs: moyenneOu(d.map((x) => x.carteMs)),
      vramMo: Math.max(...d.map((x) => x.vramMo ?? 0)) || null,
    };
  }).sort((a, b) => ordre.indexOf(a.version) - ordre.indexOf(b.version) || b.minutes - a.minutes);
}

/** Assez de jeu dans une version pour que ses mesures veuillent dire quelque chose. */
const MINUTES_PAR_VERSION = 10;
/** Des mesures existent pour une version d'avant, pas encore assez pour celle-ci. */
export function aRemesurer(minutes: Gardee<Minute>[], version: string): boolean {
  const n = minutes.filter((m) => m.versionJeu === version).length;
  return n < MINUTES_PAR_VERSION && minutes.length - n >= MINUTES_PAR_VERSION;
}
