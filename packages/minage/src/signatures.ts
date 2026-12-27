// Le nombre lu sur le radar en minage : quel minerai, et combien de roches.
// Les valeurs viennent du paquet donnees/patchs/<version>/signatures.json (fichiers du jeu, jamais codées ici).
// Le radar additionne les roches d'un même groupe : deux roches donnent deux fois la valeur d'une seule.
// Un gisement a le même nombre pour toutes ses roches ; les gemmes ramassées à la main (ou au ROC) ont
// toutes le même entre elles, donc le nombre en donne le genre, pas la gemme.
import type { ModeRecolte, PaquetGisements, ZoneGisements } from './gisements';

export interface TirageGroupe { min: number; max: number; part_pct: number }
export interface GroupeRoches {
  /** Chance que la roche apparaisse en groupe ; sinon elle est seule. */
  chance_pct: number;
  tirages: TirageGroupe[];
  source?: string;
}
export interface SignatureGisement {
  gisement: string;
  materiau: string;
  mode: ModeRecolte;
  /** La valeur d'une seule roche. */
  signature: number;
  source: string;
  groupes: GroupeRoches[];
  /** Le plus grand groupe que le jeu fait apparaître. */
  roches_max: number;
}
export interface AutreEcho { groupe: string; signature: number; exemples: string[]; grappes: GroupeRoches[] }
export interface PaquetSignatures {
  version_jeu: string;
  lu_le: string;
  source: string;
  confiance: 'haute' | 'moyenne' | 'faible';
  remarque: string;
  signatures: SignatureGisement[];
  autres: AutreEcho[];
}

/** Une famille d'échos : un minerai, ou toutes les gemmes d'un mode, qui partagent la même valeur. */
export interface FamilleSignature {
  id: string;
  mode: ModeRecolte;
  materiaux: string[];
  signature: number;
  roches_max: number;
  /** Chance de chaque taille de groupe, de 0 à 1 ; l'indice est le nombre de roches (l'indice 0 ne sert pas). */
  tailles: number[];
}

export type NiveauPiste = 'sure' | 'probable' | 'possible' | 'rare';
export interface PisteSignature {
  famille: FamilleSignature;
  roches: number;
  /** Écart entre le nombre lu et le nombre attendu ; 0 quand il tombe juste. */
  ecart: number;
  /** Part du minerai dans la zone du joueur ; null si la zone n'est pas connue. */
  part_pct: number | null;
  /** `habituel` : le jeu fait apparaître des groupes de cette taille ; `entame` : moins, des roches ont dû être
   *  cassées ; `trop` : plus que le plus grand groupe du jeu, donc deux groupes proches. */
  taille: 'habituel' | 'entame' | 'trop';
  niveau: NiveauPiste;
}
export interface LectureSignature {
  valeur: number;
  pistes: PisteSignature[];
  /** Vrai si au moins une piste tombe juste ; sinon ce sont les nombres les plus proches (chiffre mal lu ?). */
  juste: boolean;
  /** Les échos qui ne sont pas du minage : épaves, débris, plantes. */
  autres: { genre: 'epave' | 'debris' | 'plante'; nombre: number; signature: number }[];
}

/** Au-delà du plus grand groupe du jeu, on admet deux groupes côte à côte, pas plus. */
const GROUPES_COTE_A_COTE = 2;
/** Écart admis quand rien ne tombe juste : de quoi rattraper un chiffre mal lu, pas confondre deux minerais. */
const ECART_MAX = 60;
/** Ce que pèse une taille que le jeu ne tire pas : un groupe entamé, ou deux groupes voisins. */
const POIDS_ENTAME = 0.15;
const POIDS_TROP = 0.02;

function tailles(groupes: GroupeRoches[], max: number): number[] {
  const p = new Array<number>(max + 1).fill(0);
  if (!groupes.length) { if (max >= 1) p[1] = 1; return p; }
  for (const g of groupes) {
    const chance = Math.min(1, g.chance_pct / 100), total = g.tirages.reduce((s, t) => s + t.part_pct, 0) || 1;
    if (max >= 1) p[1] += (1 - chance) / groupes.length;
    for (const t of g.tirages) {
      const parTaille = (chance * t.part_pct) / total / (t.max - t.min + 1) / groupes.length;
      for (let n = t.min; n <= t.max && n <= max; n++) p[n] += parTaille;
    }
  }
  return p;
}

/** Les échos de minage du paquet : un par minerai (surface et astéroïde réunis), un pour les gemmes de chaque mode. */
export function familles(p: PaquetSignatures): FamilleSignature[] {
  const parCle = new Map<string, SignatureGisement[]>();
  for (const s of p.signatures) {
    const cle = s.mode === 'vaisseau' ? s.materiau : `gemmes-${s.mode}-${s.signature}`;
    parCle.set(cle, [...(parCle.get(cle) ?? []), s]);
  }
  return [...parCle].map(([id, l]) => {
    const roches_max = Math.max(1, ...l.map((s) => s.roches_max));
    // Le premier groupe d'un gisement est le sien ; les suivants sont des cas rares d'un seul endroit du jeu.
    const parGisement = l.map((s) => tailles(s.groupes.slice(0, 1), roches_max));
    return {
      id, mode: l[0].mode, materiaux: [...new Set(l.map((s) => s.materiau))], signature: l[0].signature, roches_max,
      tailles: Array.from({ length: roches_max + 1 }, (_, n) => parGisement.reduce((s, t) => s + t[n], 0) / l.length),
    };
  }).sort((a, b) => a.signature - b.signature);
}

const partDans = (z: ZoneGisements, f: FamilleSignature) =>
  (z.modes[f.mode]?.parts ?? []).filter((x) => f.materiaux.includes(x.materiau)).reduce((s, x) => s + x.part_pct, 0);

/** Lit le nombre tapé : « 12 680 », « 12.680 » et « 12680 » disent la même chose. null si ce n'est pas un nombre. */
export function lireNombre(saisie: string): number | null {
  const t = saisie.replace(/[\s.,'’\u00a0\u202f]/g, '');
  return /^\d{1,7}$/.test(t) && Number(t) > 0 ? Number(t) : null;
}

/**
 * Ce que peut être l'écho lu sur le radar, du plus au moins vraisemblable. `zones` : les gisements là où est le
 * joueur (un astre, ou les champs d'astéroïdes du système) ; un minerai que le jeu n'y met pas passe en dernier.
 */
export function lireSignature(p: PaquetSignatures, valeur: number, options: { zones?: ZoneGisements[]; mode?: ModeRecolte } = {}): LectureSignature {
  const connues = familles(p).filter((f) => !options.mode || f.mode === options.mode);
  const zones = options.zones?.length ? options.zones : null;
  const brutes: (PisteSignature & { poids: number })[] = [];
  for (const f of connues) {
    const roches = Math.round(valeur / f.signature);
    if (roches < 1 || roches > f.roches_max * GROUPES_COTE_A_COTE) continue;
    const ecart = valeur - roches * f.signature;
    const chance = f.tailles[roches] ?? 0;
    const taille = chance > 0 ? 'habituel' as const : roches > f.roches_max ? 'trop' as const : 'entame' as const;
    const part_pct = zones ? Math.max(...zones.map((z) => partDans(z, f))) : null;
    const poids = (chance > 0 ? chance : taille === 'trop' ? POIDS_TROP : POIDS_ENTAME) * (part_pct === null ? 1 : Math.max(0.05, part_pct) / 100);
    brutes.push({ famille: f, roches, ecart, part_pct, taille, niveau: 'possible', poids });
  }
  const justes = brutes.filter((x) => x.ecart === 0);
  const retenues = justes.length ? justes : brutes.filter((x) => Math.abs(x.ecart) <= ECART_MAX).sort((a, b) => Math.abs(a.ecart) - Math.abs(b.ecart)).slice(0, 4);
  // Sans piste juste, l'écart compte d'abord : on corrige une lecture, on ne devine pas un minerai.
  retenues.sort((a, b) => (justes.length ? 0 : Math.abs(a.ecart) - Math.abs(b.ecart)) || b.poids - a.poids);
  const total = retenues.reduce((s, x) => s + x.poids, 0) || 1;
  const pistes = retenues.map(({ poids, ...x }) => {
    const part = poids / total;
    // Un seul minerai tombe juste : le nombre suffit, même là où le jeu n'en place pas d'habitude.
    const seule = retenues.length === 1 && x.taille !== 'trop';
    const niveau: NiveauPiste = !justes.length ? 'possible' : seule ? (x.part_pct === 0 ? 'probable' : 'sure') : x.taille === 'trop' || x.part_pct === 0 ? 'rare' : part >= 0.95 ? 'sure' : part >= 0.5 ? 'probable' : part >= 0.1 ? 'possible' : 'rare';
    return { ...x, niveau };
  });
  return { valeur, pistes, juste: justes.length > 0, autres: autresEchos(p, valeur) };
}

function autresEchos(p: PaquetSignatures, valeur: number): LectureSignature['autres'] {
  const vus = new Map<string, LectureSignature['autres'][number]>();
  for (const a of p.autres) {
    const genre = /derelict/i.test(a.groupe) ? 'epave' as const : /salvage/i.test(a.groupe) ? 'debris' as const : 'plante' as const;
    const nombre = valeur / a.signature;
    const max = Math.max(1, ...a.grappes.flatMap((g) => g.tirages.map((t) => t.max)));
    if (!Number.isInteger(nombre) || nombre < 1 || nombre > max) continue;
    // Une carcasse seule est une épave ; en grappe, ce sont des morceaux à récupérer.
    const g = genre === 'epave' && nombre > 1 ? 'debris' as const : genre;
    vus.set(g, { genre: g, nombre, signature: a.signature });
  }
  return [...vus.values()];
}

/** L'aide-mémoire d'un minerai : ce que le radar affiche pour 1, 2, 3… roches. */
export const valeursAttendues = (f: FamilleSignature) =>
  Array.from({ length: f.roches_max }, (_, i) => ({ roches: i + 1, valeur: f.signature * (i + 1), habituel: f.tailles[i + 1] > 0 }));

/** Les gisements là où est le joueur : l'astre dont le code est donné, sinon les champs d'astéroïdes du système. */
export function zonesDuJoueur(g: PaquetGisements, astre: string | null, systeme: string | null): ZoneGisements[] {
  const surAstre = astre ? g.zones.filter((z) => z.fiche === astre) : [];
  if (surAstre.length || !systeme) return surAstre;
  return g.zones.filter((z) => z.genre === 'champ' && z.systeme === systeme);
}
