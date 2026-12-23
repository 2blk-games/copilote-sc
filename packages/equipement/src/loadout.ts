// L'équipement d'un vaisseau : celui du jeu par défaut, les armes que le joueur met à la place,
// et le bilan chiffré de l'ensemble. Le joueur choisit ; l'app ne règle rien dans le jeu.
import { dpsParGenre, nomAffiche, pression, somme } from './armes';
import type { Arme, Bouclier, Degats, Emplacement, Missile, PaquetEquipement, Vaisseau } from './types';

/** Accès par identifiant, sans tenir compte de la casse (la télémétrie et le DataCore n'ont pas toujours la même). */
export class Arsenal {
  readonly armes = new Map<string, Arme>();
  readonly missiles = new Map<string, Missile>();
  readonly boucliers = new Map<string, Bouclier>();
  readonly vaisseaux = new Map<string, Vaisseau>();
  readonly noms = new Map<string, string>();

  constructor(readonly paquet: PaquetEquipement) {
    for (const a of paquet.armes) this.armes.set(a.id.toLowerCase(), a);
    for (const m of paquet.missiles) this.missiles.set(m.id.toLowerCase(), m);
    for (const b of paquet.boucliers) this.boucliers.set(b.id.toLowerCase(), b);
    for (const v of paquet.vaisseaux) this.vaisseaux.set(v.id.toLowerCase(), v);
    for (const c of paquet.composants) this.noms.set(c.id.toLowerCase(), nomAffiche(c));
  }
  arme = (id: string | undefined) => (id ? this.armes.get(id.toLowerCase()) : undefined);
  vaisseau = (id: string | undefined | null) => (id ? this.vaisseaux.get(id.toLowerCase()) : undefined);
}

/**
 * Qui tire avec cet emplacement. Le paquet range parmi les tourelles tout canon posé sur un support orientable du jeu,
 * même quand le pilote le commande (nez du Mustang, canons latéraux du Freelancer). On se fie au nom de l'emplacement et
 * à l'équipage : seul à bord, tout est au pilote ; hors d'une tourelle aussi ; une tourelle d'un grand équipage, non.
 */
export function posteDe(v: Vaisseau, e: Emplacement): Emplacement['poste'] {
  if (v.equipage === 1 || !/turret/i.test(e.port) || /pilot/i.test(e.port)) return 'pilote';
  return (v.equipage ?? 0) > 2 ? 'tourelle' : e.poste;
}

/** Choix du joueur : rang de l'emplacement dans `vaisseau.armes` → identifiant de l'arme posée. */
export type Choix = Record<number, string>;

/** Tailles d'arme qu'un emplacement accepte. Sans monture connue, seule la taille de l'arme d'origine est sûre. */
export function taillesAcceptees(ars: Arsenal, e: Emplacement): [number, number] {
  if (e.taille_max) return [e.taille_min ?? e.taille_max, e.taille_max];
  const t = ars.arme(e.arme)?.taille ?? 0;
  return [t, t];
}

const convient = (ars: Arsenal, e: Emplacement, a: Arme) => {
  const [mini, maxi] = taillesAcceptees(ars, e);
  const origine = a.id.toLowerCase() === e.arme.toLowerCase();
  // L'arme d'origine va toujours, même plus petite que la monture (nez de l'Avenger Titan Renegade).
  // Une arme propre à un vaisseau ne se monte pas ailleurs ; et son emplacement ne prend qu'elle.
  if (origine || ars.arme(e.arme)?.propre || a.propre) return origine;
  return a.taille !== null && a.taille >= mini && a.taille <= maxi;
};

/** Les armes qu'on peut poser sur un emplacement, de la plus forte à la plus faible. */
export function armesCompatibles(ars: Arsenal, e: Emplacement): Arme[] {
  const d = (a: Arme) => somme(dpsParGenre(a) ?? {});
  return ars.paquet.armes.filter((a) => convient(ars, e, a)).sort((x, y) => d(y) - d(x));
}

/** L'arme posée sur un emplacement : le choix du joueur s'il est valable, sinon celle du jeu. */
export function armePosee(ars: Arsenal, v: Vaisseau, rang: number, choix: Choix = {}): Arme | undefined {
  const e = v.armes[rang];
  if (!e) return undefined;
  const voulue = ars.arme(choix[rang]);
  return voulue && convient(ars, e, voulue) ? voulue : ars.arme(e.arme);
}

export interface Bilan {
  /** Dégâts par seconde des armes du pilote, des tourelles, et des deux. */
  dpsPilote: number;
  dpsTourelles: number;
  dps: number;
  /** Dégâts d'une pression sur toutes les armes du pilote. */
  alphaPilote: number;
  parGenre: Degats;
  /** Nombre d'armes dont la cadence ou les dégâts ne sont pas connus : leur DPS n'est pas dans le total. */
  nonComptees: number;
  boucliers: { points: number; regen: number; nombre: number };
  missiles: { nombre: number; degats: number };
}

export function bilan(ars: Arsenal, v: Vaisseau, choix: Choix = {}): Bilan {
  const b: Bilan = { dpsPilote: 0, dpsTourelles: 0, dps: 0, alphaPilote: 0, parGenre: {}, nonComptees: 0,
    boucliers: { points: 0, regen: 0, nombre: 0 }, missiles: { nombre: 0, degats: 0 } };
  v.armes.forEach((e, rang) => {
    const a = armePosee(ars, v, rang, choix);
    if (!a) return;
    const pilote = posteDe(v, e) === 'pilote';
    if (pilote) b.alphaPilote += pression(a) ?? 0;
    const d = dpsParGenre(a);
    if (!d) { b.nonComptees += 1; return; }
    const total = somme(d);
    if (pilote) b.dpsPilote += total; else b.dpsTourelles += total;
    for (const [g, x] of Object.entries(d)) b.parGenre[g] = (b.parGenre[g] ?? 0) + x;
  });
  b.dps = b.dpsPilote + b.dpsTourelles;
  for (const id of v.boucliers) {
    const s = ars.boucliers.get(id.toLowerCase());
    if (!s) continue;
    b.boucliers.points += s.points;
    b.boucliers.regen += s.regen_s;
    b.boucliers.nombre += 1;
  }
  for (const [id, n] of Object.entries(v.missiles)) {
    const m = ars.missiles.get(id.toLowerCase());
    b.missiles.nombre += n;
    if (m) b.missiles.degats += n * somme(m.degats);
  }
  return b;
}

/** Ne garde du choix que ce qui change vraiment l'équipement par défaut. */
export function nettoyerChoix(ars: Arsenal, v: Vaisseau, choix: Choix): Choix {
  const net: Choix = {};
  v.armes.forEach((e, rang) => {
    const a = armePosee(ars, v, rang, choix);
    if (a && a.id.toLowerCase() !== e.arme.toLowerCase()) net[rang] = a.id;
  });
  return net;
}

/** Pose la même arme sur tous les emplacements du même poste qui l'acceptent. */
export function poserPartout(ars: Arsenal, v: Vaisseau, choix: Choix, idArme: string, poste: Emplacement['poste']): Choix {
  const a = ars.arme(idArme);
  if (!a || a.taille === null) return choix;
  const suite = { ...choix };
  v.armes.forEach((e, rang) => {
    if (posteDe(v, e) === poste && convient(ars, e, a)) suite[rang] = a.id;
  });
  return nettoyerChoix(ars, v, suite);
}
