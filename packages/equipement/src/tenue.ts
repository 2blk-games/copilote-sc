// La tenue portée : ce qu'elle supporte (froid, chaleur, radiations), ce qu'elle arrête, et l'alerte quand le
// lieu est trop hostile pour elle. Calculs purs : les pièces viennent du Game.log, leurs fiches du paquet du patch.
//
// Le jeu n'écrit pas comment il combine les pièces pour la température. On donne donc deux bornes au lieu
// d'un faux chiffre : la plage que TOUTE la tenue supporte, et celle de sa zone la plus solide. Entre les deux,
// l'app dit quelle partie dépasse sa limite.
import type { Emplacement, PiecePortee } from '@copilote/domaine';
import { arret, type GenreDegat, type PaquetArmurerie, type PieceArmure } from './pied';

export type Plage = { min: number; max: number };

export interface PaquetClimats {
  meta: { version_jeu: string; lu_le: string; confiance: string; source: string; notes?: string[] };
  /** Ce que supporte un corps sans protection. */
  corps_nu: { temperature_min_c: number; temperature_max_c: number; source: string };
  /** Température de référence par astre (code du jeu, « Stanton2b »). Une estimation : ni nuit, ni altitude, ni vent. */
  astres: Record<string, { reference_c: number; source: string }>;
}

export type Zone = 'tete' | 'torse' | 'bras' | 'jambes';
export const NOMS_ZONES: Record<Zone, string> = { tete: 'Tête', torse: 'Torse', bras: 'Bras', jambes: 'Jambes' };
const ARMURE_DE: Record<Zone, Emplacement> = { tete: 'casque', torse: 'torse', bras: 'bras', jambes: 'jambes' };
const ZONES = Object.keys(ARMURE_DE) as Zone[];

export interface PieceLue {
  emplacement: Emplacement;
  classe: string;
  /** null : la pièce n'est pas dans le paquet du patch. */
  fiche: PieceArmure | null;
}

export interface ZoneCouverte {
  zone: Zone;
  /** Pièce extérieure : l'armure, sinon la combinaison ; null si la zone est nue (ou la pièce inconnue). */
  piece: PieceArmure | null;
  /** Une pièce la couvre, mais le paquet ne la connaît pas : rien n'est affirmé sur elle. */
  inconnue: boolean;
  plage: Plage | null;
  arret: Partial<Record<GenreDegat, number>>;
}

export interface BilanTenue {
  pieces: PieceLue[];
  zones: ZoneCouverte[];
  /** Ce que toute la tenue supporte : la plage de sa zone la plus fragile. */
  plage: Plage | null;
  /** Ce que supporte au moins une zone : au-delà, plus rien ne tient. */
  plageLarge: Plage | null;
  /** La pièce la plus faible contre les radiations (REM et REM/s, unités des fiches du jeu) ; null s'il manque une protection. */
  radiation: { capacite: number; dissipation: number } | null;
}

/** La clé d'une tenue dans l'index des hologrammes : la même que `cle_tenue` dans app/src-tauri/src/hologrammes.rs. */
export const cleTenue = (pieces: readonly Pick<PiecePortee, 'classe'>[]) => pieces.map((p) => p.classe).join('+');

/** Ce que l'hologramme porte quand la tenue est inconnue, ou qu'il ne reste rien à montrer. */
const COMBINAISON = { classe: 'rsi_odyssey_undersuit_01_01_01' };
/** Les pièces que l'hologramme montre : le même choix que `pieces_montrees` dans app/src-tauri/src/hologrammes.rs. */
export function piecesMontrees(tenue: readonly PiecePortee[] | null, visageDecouvert: boolean): Pick<PiecePortee, 'classe'>[] {
  const l = (tenue ?? []).filter((p) => !(visageDecouvert && p.emplacement === 'casque'));
  return l.length ? l : [COMBINAISON];
}

/** La fiche d'une classe portée : le paquet range une fiche par modèle, sans la couleur (`…_core_04_01_01` → `…_core_04`). */
export function ficheDe(paquet: PaquetArmurerie, classe: string): PieceArmure | null {
  for (let id = classe.toLowerCase(); id; id = id.slice(0, Math.max(0, id.lastIndexOf('_'))))
    if (paquet.armures[id]) return paquet.armures[id];
  return null;
}

const plageDe = (p: PieceArmure | null): Plage | null =>
  p?.temperature_min_c === undefined || p.temperature_max_c === undefined ? null : { min: p.temperature_min_c, max: p.temperature_max_c };

export function bilanTenue(portees: readonly PiecePortee[], paquet: PaquetArmurerie, climats: PaquetClimats): BilanTenue {
  const pieces = portees.map((p) => ({ ...p, fiche: ficheDe(paquet, p.classe) }));
  const en = (e: Emplacement) => pieces.find((p) => p.emplacement === e);
  const nu: Plage = { min: climats.corps_nu.temperature_min_c, max: climats.corps_nu.temperature_max_c };
  const zones = ZONES.map((zone): ZoneCouverte => {
    // La combinaison couvre tout sauf la tête ; l'armure se porte par-dessus.
    const couches = [en(ARMURE_DE[zone]), zone === 'tete' ? undefined : en('combinaison')].filter((p) => p !== undefined);
    const dehors = couches[0];
    const inconnue = couches.some((c) => !c.fiche);
    const plages = couches.map((c) => plageDe(c.fiche)).filter((p) => p !== null);
    const protection = dehors?.fiche?.protection ? paquet.protections[dehors.fiche.protection] : undefined;
    const arrets: ZoneCouverte['arret'] = {};
    for (const g of ['physique', 'energie', 'etourdissement'] as const) {
      const a = arret(protection, g);
      if (a !== null) arrets[g] = a;
    }
    return {
      zone, inconnue, piece: dehors?.fiche ?? null, arret: arrets,
      plage: !couches.length ? nu : inconnue || !plages.length ? null : { min: Math.min(...plages.map((p) => p.min)), max: Math.max(...plages.map((p) => p.max)) },
    };
  });
  const lues = zones.map((z) => z.plage).filter((p) => p !== null);
  const rad = zones.map((z) => z.piece).filter((p) => p?.radiation_capacite !== undefined && p.radiation_dissipation_s !== undefined);
  return {
    pieces, zones,
    plage: lues.length ? { min: Math.max(...lues.map((p) => p.min)), max: Math.min(...lues.map((p) => p.max)) } : null,
    plageLarge: lues.length ? { min: Math.min(...lues.map((p) => p.min)), max: Math.max(...lues.map((p) => p.max)) } : null,
    radiation: rad.length === zones.length
      ? { capacite: Math.min(...rad.map((p) => p!.radiation_capacite!)), dissipation: Math.min(...rad.map((p) => p!.radiation_dissipation_s!)) }
      : null,
  };
}

export interface Verdict {
  sens: 'froid' | 'chaud';
  /** Vrai : aucune zone ne tient. Faux : seules `zones` dépassent leur limite. */
  toutes: boolean;
  zones: Zone[];
  /** La limite franchie par toute la tenue : celle de la zone la plus fragile. */
  limite: number;
}

/** Ce qui lâche à cette température ; null si tout tient. */
export function verdict(b: BilanTenue, celsius: number): Verdict | null {
  const connues = b.zones.filter((z) => z.plage);
  for (const sens of ['froid', 'chaud'] as const) {
    const lachent = connues.filter((z) => (sens === 'froid' ? celsius < z.plage!.min : celsius > z.plage!.max));
    if (lachent.length)
      return { sens, toutes: lachent.length === connues.length, zones: lachent.map((z) => z.zone), limite: sens === 'froid' ? b.plage!.min : b.plage!.max };
  }
  return null;
}

/** Les températures que le joueur a déjà rencontrées sur un astre, relevées par la télémétrie sur ce PC. */
export interface Releve { min: number; max: number }

export interface AlerteTenue {
  ton: 'attention' | 'danger';
  /** `mesure` : le jeu donne la valeur en ce moment ; `releve` : tu l'as déjà rencontrée là-bas ; `estime` : fiche du jeu, à prendre avec prudence. */
  origine: 'mesure' | 'releve' | 'estime';
  genre: 'froid' | 'chaud' | 'radiation';
  /** Pour le pied d'écran : « trop froid pour ta tenue ». */
  court: string;
  titre: string;
  texte: string;
}

const deg = (x: number) => `${Math.round(x).toLocaleString('fr-FR').replace('-', '−')} °C`;
const MOTS = { froid: 'trop froid', chaud: 'trop chaud' } as const;
const lister = (z: Zone[]) => z.map((x) => ({ tete: 'la tête', torse: 'le torse', bras: 'les bras', jambes: 'les jambes' })[x]).join(', ').replace(/, ([^,]*)$/, ' et $1');

/** Là où tu marches, avec ce que le jeu mesure. */
export function alerteSurPlace(b: BilanTenue, exterieurC: number, radiation: number): AlerteTenue | null {
  const v = verdict(b, exterieurC);
  if (v) {
    const tient = `jusqu'à ${deg(v.limite)}`;
    const pluriel = v.zones.length > 1 || v.zones[0] === 'bras' || v.zones[0] === 'jambes';
    return {
      ton: v.toutes ? 'danger' : 'attention', origine: 'mesure', genre: v.sens, court: `${MOTS[v.sens]} pour ta tenue`,
      titre: `${v.sens === 'froid' ? 'Trop froid' : 'Trop chaud'} pour ta tenue`,
      texte: `Il fait ${deg(exterieurC)}. ${v.toutes ? `Ta tenue tient ${tient}.` : `Point faible : ${lister(v.zones)}, qui ${pluriel ? 'tiennent' : 'tient'} ${tient}.`}`,
    };
  }
  // Au-dessous de ce que la tenue évacue, la dose ne monte pas.
  if (b.radiation && radiation > b.radiation.dissipation)
    return {
      ton: 'attention', origine: 'mesure', genre: 'radiation', court: 'radiations trop fortes pour ta tenue', titre: 'Radiations trop fortes',
      texte: `${Math.round(radiation).toLocaleString('fr-FR')} REM/s dehors, ta tenue en évacue ${Math.round(b.radiation.dissipation).toLocaleString('fr-FR')}.`,
    };
  return null;
}

/**
 * Avant d'arriver ou de sortir. D'abord ce que tu as déjà mesuré là-bas, sinon la température de référence du jeu,
 * annoncée comme une estimation. Jamais « danger » : rien n'est encore mesuré sur place.
 */
export function alerteAvant(b: BilanTenue, astre: string, climat: { reference_c: number } | undefined, releve: Releve | undefined): AlerteTenue | null {
  if (releve)
    for (const t of [releve.min, releve.max]) {
      const v = verdict(b, t);
      if (v)
        return {
          ton: 'attention', origine: 'releve', genre: v.sens, court: `${astre} : ${MOTS[v.sens]} pour ta tenue`, titre: `${astre} : ${MOTS[v.sens]} pour ta tenue`,
          texte: `Tu y as déjà relevé ${deg(t)}, ta tenue tient jusqu'à ${deg(v.limite)}.`,
        };
    }
  const v = climat && verdict(b, climat.reference_c);
  if (!v) return null;
  return {
    ton: 'attention', origine: 'estime', genre: v.sens, court: `${astre} : sans doute ${MOTS[v.sens]} pour ta tenue`, titre: `${astre} : sans doute ${MOTS[v.sens]} pour ta tenue`,
    texte: `Environ ${deg(climat.reference_c)} d'après les fiches du jeu, ta tenue tient jusqu'à ${deg(v.limite)}. Estimation : l'heure et l'altitude changent beaucoup la vraie valeur.${releve ? ` Tu y as relevé de ${deg(releve.min)} à ${deg(releve.max)}.` : ''}`,
  };
}

/** Ajoute un relevé ; rend le même objet si rien ne change, pour ne pas réécrire le stockage. */
export function releverTemperature(r: Releve | undefined, celsius: number): Releve {
  if (r && celsius >= r.min && celsius <= r.max) return r;
  return { min: Math.min(r?.min ?? celsius, celsius), max: Math.max(r?.max ?? celsius, celsius) };
}
