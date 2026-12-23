// L'équipement à pied : armes de poing et d'épaule, pièces d'armure. Calculs purs sur le paquet « armurerie » du patch.
// Rien ici n'invente une valeur : quand la fiche ne permet pas un chiffre sûr (tir à charge), on ne le donne pas.

export type GenreDegat = 'physique' | 'energie' | 'distorsion' | 'thermique' | 'biochimique' | 'etourdissement';
export type DegatsPied = Partial<Record<GenreDegat, number>>;

export interface ModeTir {
  mode: 'coup' | 'rafale' | 'salve' | 'charge' | 'faisceau';
  cadence_tr_min?: number | null;
  degats_tir?: DegatsPied;
  /** Dégâts d'un tir chargé à fond (mode « charge »). */
  degats_tir_charge?: DegatsPied;
  degats_s?: DegatsPied;
  plombs?: number;
  munitions_par_tir?: number;
  salve?: number | null;
  repos_s?: number | null;
  charge_s?: number | null;
  portee_pleine_m?: number | null;
  portee_nulle_m?: number | null;
}

export interface ArmePied {
  id: string;
  nom: string;
  nom_fr?: string | null;
  fabricant: string;
  genre: string;
  famille: 'balistique' | 'energie';
  gabarit?: 'poing' | 'epaule' | 'lourde' | null;
  taille?: number | null;
  modes: ModeTir[];
  masse_kg?: number;
  chargeur?: number;
  vitesse_m_s?: number | null;
  duree_vie_s?: number | null;
  /** Perte de dégâts du genre principal : à partir de `debut_m`, `par_m` de moins par mètre, jamais sous `plancher`. */
  chute?: { debut_m: number; par_m: number; plancher: number };
  variantes?: number;
  source: string;
}

export interface Protection { source: string; degats_recus: Partial<Record<GenreDegat, number | null>> }

export interface PieceArmure {
  id: string;
  nom: string;
  nom_fr?: string;
  piece: 'torse' | 'bras' | 'jambes' | 'casque' | 'sac' | 'combinaison';
  classe?: 'legere' | 'moyenne' | 'lourde' | null;
  variantes?: number;
  temperature_min_c?: number;
  temperature_max_c?: number;
  radiation_capacite?: number;
  radiation_dissipation_s?: number;
  protection?: string;
  rangement_uscu?: number;
  source: string;
}

export interface PaquetArmurerie {
  meta: { version_jeu: string; lu_le: string; confiance: string; source: string; notes?: string[] };
  armes: Record<string, ArmePied>;
  protections: Record<string, Protection>;
  armures: Record<string, PieceArmure>;
}

const somme = (d: DegatsPied | undefined) => Object.values(d ?? {}).reduce((s, v) => s + (v ?? 0), 0);

/** Le genre de dégât qui pèse le plus dans un tir. */
export function genreDominant(d: DegatsPied | undefined): GenreDegat | null {
  const e = Object.entries(d ?? {}) as [GenreDegat, number][];
  return e.length ? e.reduce((a, b) => (b[1] > a[1] ? b : a))[0] : null;
}

/** Dégâts d'un tir (tous plombs comptés), ou par seconde pour un faisceau. */
export const degatsTir = (m: ModeTir): number => somme(m.mode === 'faisceau' ? m.degats_s : m.degats_tir);

/**
 * Dégâts d'un tir à une distance donnée. Seul le genre principal faiblit, plomb par plomb, comme l'écrit la fiche de la munition.
 * Un faisceau garde ses dégâts jusqu'à sa portée pleine puis tombe en ligne droite jusqu'à zéro.
 */
export function degatsADistance(a: ArmePied, m: ModeTir, metres: number): number {
  const base = degatsTir(m);
  if (m.mode === 'faisceau') {
    const pleine = m.portee_pleine_m ?? 0, nulle = m.portee_nulle_m ?? pleine;
    if (metres <= pleine) return base;
    if (metres >= nulle) return 0;
    return base * (nulle - metres) / (nulle - pleine);
  }
  const portee = porteeMax(a);
  if (portee !== null && metres > portee) return 0;
  const genre = genreDominant(m.degats_tir);
  if (!a.chute || !genre || metres <= a.chute.debut_m) return base;
  const plombs = m.plombs ?? 1;
  const parPlomb = (m.degats_tir?.[genre] ?? 0) / plombs;
  const reduit = Math.max(Math.min(parPlomb, a.chute.plancher), parPlomb - a.chute.par_m * (metres - a.chute.debut_m));
  return base - (parPlomb - reduit) * plombs;
}

/** Distance au bout de laquelle le projectile disparaît (vitesse × durée de vie). */
export const porteeMax = (a: ArmePied): number | null =>
  a.vitesse_m_s && a.duree_vie_s ? a.vitesse_m_s * a.duree_vie_s : null;

/**
 * Dégâts par seconde en tir continu, sans compter le rechargement.
 * Salve : les tirs de la salve à sa cadence, puis le repos écrit dans la fiche. Tir à charge : pas de chiffre sûr, null.
 */
export function dpsMode(m: ModeTir, parTir = degatsTir(m)): number | null {
  if (m.mode === 'faisceau') return parTir;
  if (m.mode === 'charge' || !m.cadence_tr_min) return null;
  if (m.mode === 'salve') {
    const n = m.salve ?? 1;
    return (n * parTir) / (n * 60 / m.cadence_tr_min + (m.repos_s ?? 0));
  }
  return parTir * m.cadence_tr_min / 60;
}

/** Dégâts par seconde d'une arme sur un mode. Une arme à un seul tir par chargeur (lance-roquettes), ou sans chargeur lu, n'en a pas. */
export function dpsArme(a: ArmePied, m: ModeTir, parTir = degatsTir(m)): number | null {
  if (m.mode === 'faisceau') return dpsMode(m, parTir);
  const tirs = tirsParChargeur(a, m);
  // Chargeur inconnu ou d'un seul coup : la cadence de la fiche ne dit rien du rythme réel.
  return tirs === null || tirs <= 1 ? null : dpsMode(m, parTir);
}

/** Nombre de tirs dans un chargeur, pour ce mode. */
export const tirsParChargeur = (a: ArmePied, m: ModeTir): number | null =>
  a.chargeur && m.mode !== 'faisceau' ? Math.floor(a.chargeur / (m.munitions_par_tir ?? 1)) : null;

/** Dégâts d'un chargeur vidé à bout portant. */
export function degatsChargeur(a: ArmePied, m: ModeTir): number | null {
  const t = tirsParChargeur(a, m);
  return t === null ? null : t * degatsTir(m);
}

/** Le mode qui fait le plus de dégâts par seconde ; à défaut le premier de la fiche. */
export function meilleurMode(a: ArmePied): ModeTir {
  return a.modes.reduce((x, y) => ((dpsArme(a, y) ?? -1) > (dpsArme(a, x) ?? -1) ? y : x), a.modes[0]);
}

// --- Armures ---

/** Part des dégâts arrêtée par une protection (0,4 = 40 % de dégâts en moins), d'après la fiche de sa classe. */
export function arret(p: Protection | undefined, genre: GenreDegat = 'physique'): number | null {
  const recu = p?.degats_recus[genre];
  return recu === null || recu === undefined ? null : Math.round((1 - recu) * 1000) / 1000;
}

/** La pièce supporte-t-elle cette température, d'après sa fiche ? null si la fiche ne donne pas de plage. */
export function tient(p: PieceArmure, celsius: number): boolean | null {
  if (p.temperature_min_c === undefined || p.temperature_max_c === undefined) return null;
  return celsius >= p.temperature_min_c && celsius <= p.temperature_max_c;
}

const MOTS_PIECE = /_(core|arms|legs|helmet|backpack|suit|undersuit|flightsuit)(?=_|$)/;

export interface Ensemble {
  id: string;
  nom: string;
  classe: PieceArmure['classe'];
  pieces: PieceArmure[];
  /** Plage de température commune à toutes les pièces qui en donnent une : la plus étroite. */
  temperature_min_c: number | null;
  temperature_max_c: number | null;
  /** Vrai si toutes les pièces donnent la même plage. */
  plage_unie: boolean;
  rangement_uscu: number;
  protection?: string;
}

const ORDRE: PieceArmure['piece'][] = ['casque', 'torse', 'bras', 'jambes', 'sac', 'combinaison'];

const MOTS_NOM = new Set(['helmet', 'core', 'arms', 'legs', 'backpack', 'undersuit', 'suit', 'armor']);

/** Le nom de l'ensemble : les mots que tous les noms de ses pièces partagent (« Novikov Helmet », « Novikov Core » → « Novikov »). */
function nomCommun(noms: string[]): string {
  const listes = noms.map((n) => n.split(' '));
  const commun = listes[0].filter((mot) => listes.every((l) => l.includes(mot)));
  if (commun.length) return commun.join(' ');
  // Pièces aux noms sans rapport : le nom de la première, sans le mot qui dit quelle pièce c'est.
  return listes[0].filter((mot) => !MOTS_NOM.has(mot.toLowerCase())).join(' ') || noms[0];
}

/** Regroupe les pièces qui portent le même nom de série dans les fiches (casque, torse, bras, jambes, sac). */
export function ensembles(paquet: PaquetArmurerie): Ensemble[] {
  const groupes = new Map<string, PieceArmure[]>();
  for (const p of Object.values(paquet.armures)) {
    // Un sac se porte avec n'importe quelle armure : il reste seul.
    const cle = p.piece === 'sac' ? p.id : p.id.replace(MOTS_PIECE, '');
    groupes.set(cle, [...(groupes.get(cle) ?? []), p]);
  }
  return [...groupes].map(([id, pieces]) => {
    pieces.sort((a, b) => ORDRE.indexOf(a.piece) - ORDRE.indexOf(b.piece));
    const avec = pieces.filter((p) => p.temperature_min_c !== undefined && p.temperature_max_c !== undefined);
    const mins = avec.map((p) => p.temperature_min_c!), maxs = avec.map((p) => p.temperature_max_c!);
    return {
      id,
      // Noms anglais : toutes les pièces en ont un, et c'est celui que les boutiques et les autres joueurs emploient.
      nom: nomCommun(pieces.map((p) => p.nom)),
      classe: pieces.find((p) => p.classe)?.classe ?? null,
      pieces,
      temperature_min_c: mins.length ? Math.max(...mins) : null,
      temperature_max_c: maxs.length ? Math.min(...maxs) : null,
      plage_unie: new Set(mins).size <= 1 && new Set(maxs).size <= 1,
      rangement_uscu: pieces.reduce((s, p) => s + (p.rangement_uscu ?? 0), 0),
      protection: pieces.find((p) => p.piece === 'torse' || p.piece === 'combinaison')?.protection ?? pieces[0].protection,
    };
  });
}
