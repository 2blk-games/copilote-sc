// Les lieux des trois systèmes et leurs liens. Distances en km, positions lues dans les fichiers du jeu.

export type IdSysteme = 'stanton' | 'pyro' | 'nyx';
export const SYSTEMES: IdSysteme[] = ['stanton', 'pyro', 'nyx'];
export type Vec3 = [number, number, number];

export type Genre =
  | 'etoile' | 'planete' | 'lune' | 'ville' | 'station' | 'portail' | 'lagrange' | 'amas' | 'antenne' | 'base_asteroide'
  | 'avant_poste' | 'centre' | 'bunker' | 'securite' | 'abri' | 'planque' | 'depot' | 'village' | 'colonie' | 'installation'
  | 'course' | 'region' | 'groupe' | 'hub';

export type ModeRessource = 'vaisseau' | 'main' | 'cueillette';

/** Une entrée du paquet de patch (donnees/patchs/<version>/carte.json). */
export interface FicheCarte {
  id: string;
  nom: string;
  nom_fr?: string;
  genre: Genre;
  systeme: IdSysteme;
  /** Code interne du jeu, celui que le Game.log emploie. */
  fiche?: string;
  /** Clé du nom dans le global.ini du jeu, quand elle diffère de `fiche`. */
  cle_nom?: string;
  pos_km: Vec3;
  /** Astre, portail ou point de Lagrange dont `pos_km` est relatif ; absent : le système. */
  repere?: string;
  autour_de?: string;
  rayon_km?: number;
  description?: string;
  description_fr?: string;
  services?: string[];
  ressources?: Partial<Record<ModeRessource, string[]>>;
}

export interface PaquetCarte {
  version_jeu: string;
  lu_le: string;
  source: string;
  confiance: 'haute' | 'moyenne' | 'faible';
  astres: FicheCarte[];
  lieux: FicheCarte[];
}

export interface Objet extends FicheCarte {
  astre: boolean;
  /** Nom affiché par le jeu du joueur, quand une traduction installée le change (« Porte de Nyx »). */
  nom_jeu?: string;
  /** Position dans le repère du système. */
  pos: Vec3;
  /** L'objet au-dessus dans le fil d'Ariane ; null pour l'étoile. */
  parent: Objet | null;
  /** Planète ou lune dont le lieu dépend. */
  surAstre: Objet | null;
  auSol: boolean;
  /** Direction de la ville principale, pour tourner le globe vers elle. */
  ville?: Vec3;
  /** Portails : système d'arrivée ; null s'il n'est pas ouvert dans le jeu. */
  vers?: IdSysteme | null;
}

export const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const mul = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
export const norme = (a: Vec3) => Math.hypot(a[0], a[1], a[2]);

const AU_SOL = new Set<Genre>([
  'ville', 'avant_poste', 'centre', 'bunker', 'securite', 'abri', 'colonie', 'village', 'planque', 'depot', 'installation',
  'course', 'region', 'groupe', 'hub',
]);

/** Les fiches des portails gardent d'anciens noms de systèmes : Magnus mène à Nyx, et Castra à Stanton. */
function arriveePortail(fiche: string): IdSysteme | null {
  if (fiche.includes('Stanton_Magnus')) return 'nyx';
  if (fiche.includes('Nyx_Castra')) return 'stanton';
  const vers = fiche.split('_').pop()?.toLowerCase();
  return SYSTEMES.find((s) => s === vers) ?? null;
}

export class Atlas {
  readonly objets = new Map<string, Objet>();
  readonly parSysteme: Record<IdSysteme, Objet[]> = { stanton: [], pyro: [], nyx: [] };
  /** Portails qui mènent à un système ouvert. */
  readonly portails: Objet[] = [];

  constructor(readonly paquet: PaquetCarte) {
    for (const [fiches, astre] of [[paquet.astres, true], [paquet.lieux, false]] as const)
      for (const f of fiches) {
        const o: Objet = { ...f, astre, pos: f.pos_km, parent: null, surAstre: null, auSol: false };
        this.objets.set(o.id, o);
        this.parSysteme[o.systeme].push(o);
      }
    for (const o of this.objets.values()) {
      const repere = o.repere ? this.objets.get(o.repere) : undefined;
      if (repere) o.pos = add(repere.pos_km, o.pos_km);
      if (repere?.astre) o.surAstre = repere;
      if (o.genre !== 'etoile') o.parent = this.objets.get(o.repere ?? o.autour_de ?? '') ?? this.etoile(o.systeme);
      if (o.surAstre) {
        const n = norme(o.pos_km);
        o.auSol = AU_SOL.has(o.genre) && n < (o.surAstre.rayon_km ?? 0) * 1.03;
        if (o.genre === 'ville') o.surAstre.ville = mul(o.pos_km, 1 / n);
      }
      if (o.genre === 'portail') {
        o.vers = arriveePortail(o.fiche ?? '');
        if (o.vers) this.portails.push(o);
      }
    }
  }

  /** Les clés de global.ini qui portent les noms des lieux. */
  clesDesNoms(): string[] {
    return [...new Set([...this.objets.values()].map((o) => o.cle_nom ?? o.fiche).filter((c) => c !== undefined))];
  }

  /** Reprend les noms que le jeu du joueur affiche (clé de global.ini vers texte). */
  nommer(textes: Record<string, string>) {
    for (const o of this.objets.values()) o.nom_jeu = textes[o.cle_nom ?? o.fiche ?? ''];
  }

  etoile(s: IdSysteme): Objet {
    return this.parSysteme[s].find((o) => o.genre === 'etoile')!;
  }

  /** Rayon de l'orbite la plus lointaine : la taille du système à l'écran. */
  etendue(s: IdSysteme): number {
    return Math.max(...this.parSysteme[s].filter((o) => o.genre === 'planete').map((o) => norme(o.pos)));
  }
}

/** Nom affiché : l'anglais, que tout le monde emploie en jeu ; en français pour les portails. */
export const titre = (o: Objet) => (o.genre === 'portail' && o.nom_fr) || o.nom;

/** Le nom à chercher dans la carte du jeu : celui que ce jeu-là affiche. */
export const nomEnJeu = (o: Objet) => o.nom_jeu ?? o.nom;
