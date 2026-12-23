// Où trouver un minerai, une gemme ou une plante : répartition par planète, lune et champ d'astéroïdes.
// Les valeurs viennent du paquet donnees/patchs/<version>/gisements.json (jamais codées ici).
// `part_pct` est la part d'un gisement parmi ceux du même mode dans une zone : ni densité, ni position.

export type ModeRecolte = 'vaisseau' | 'roc' | 'main' | 'cueillette';
export const MODES_RECOLTE: ModeRecolte[] = ['vaisseau', 'roc', 'main', 'cueillette'];

export interface ElementRoche {
  id: string;
  nom: string | null;
  nom_fr: string | null;
  min_pct: number;
  max_pct: number;
}

export interface Gisement {
  id: string;
  mode: ModeRecolte;
  materiau: string;
  nom: string | null;
  nom_fr: string | null;
  rarete?: string | null;
  composition?: ElementRoche[];
  source: string;
}

export interface PartGisement {
  gisement: string;
  materiau: string;
  part_pct: number;
}

export interface ZoneGisements {
  id: string;
  systeme: string;
  genre: 'astre' | 'champ' | 'autre';
  /** Code de l'astre dans le jeu (Stanton2b), le même que dans carte.json ; null pour un champ d'astéroïdes. */
  fiche: string | null;
  modes: Partial<Record<ModeRecolte, { poids_groupe: number | null; parts: PartGisement[] }>>;
  source: string;
}

export interface PaquetGisements {
  version_jeu: string;
  lu_le: string;
  source: string;
  confiance: 'haute' | 'moyenne' | 'faible';
  gisements: Gisement[];
  zones: ZoneGisements[];
}

export interface Materiau {
  id: string;
  nom: string;
  nom_fr: string | null;
  modes: ModeRecolte[];
  rarete: string | null;
}

export interface Trouvaille {
  zone: ZoneGisements;
  mode: ModeRecolte;
  gisement: Gisement;
  part_pct: number;
  /** Distance fournie par l'appelant (la carte), null si inconnue. */
  distance_km: number | null;
}

/** Minuscules sans accents ni ponctuation, pour comparer « Béryl (brut) » et « beryl ». */
export const normaliser = (s: string) =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** Les matériaux du paquet, un par identifiant, avec les modes où on les récolte. */
export function materiaux(p: PaquetGisements): Materiau[] {
  const parId = new Map<string, Materiau>();
  for (const g of p.gisements) {
    const m = parId.get(g.materiau);
    if (!m) {
      parId.set(g.materiau, { id: g.materiau, nom: g.nom ?? g.materiau, nom_fr: g.nom_fr, modes: [g.mode], rarete: g.rarete ?? null });
      continue;
    }
    if (!m.modes.includes(g.mode)) m.modes.push(g.mode);
    if (m.nom === m.id && g.nom) m.nom = g.nom;
    m.nom_fr ??= g.nom_fr;
    m.rarete ??= g.rarete ?? null;
  }
  return [...parId.values()].sort((a, b) => a.nom.localeCompare(b.nom));
}

/** Matériaux dont le nom français, anglais ou l'identifiant contient le texte tapé. Les débuts de nom d'abord. */
export function chercherMateriau(p: PaquetGisements, texte: string): Materiau[] {
  const q = normaliser(texte);
  if (!q) return [];
  const note = (m: Materiau) => {
    const noms = [m.nom, m.nom_fr ?? '', m.id].map(normaliser);
    if (noms.some((n) => n.startsWith(q))) return 0;
    if (noms.some((n) => n.includes(q))) return 1;
    return -1;
  };
  return materiaux(p)
    .map((m) => ({ m, n: note(m) }))
    .filter((x) => x.n >= 0)
    .sort((a, b) => a.n - b.n)
    .map((x) => x.m);
}

export interface OptionsRecherche {
  mode?: ModeRecolte;
  systemes?: string[];
  /** Distance depuis le joueur jusqu'à une zone ; l'app la calcule avec la carte. */
  distanceKm?: (zone: ZoneGisements) => number | null;
}

/**
 * Les zones où un matériau apparaît, de la meilleure part à la plus faible.
 * À part égale, la zone la plus proche passe devant ; une distance inconnue passe en dernier.
 */
export function ouTrouver(p: PaquetGisements, materiau: string, options: OptionsRecherche = {}): Trouvaille[] {
  const parId = new Map(p.gisements.map((g) => [g.id, g]));
  const resultats: Trouvaille[] = [];
  for (const zone of p.zones) {
    if (options.systemes && !options.systemes.includes(zone.systeme)) continue;
    for (const mode of MODES_RECOLTE) {
      if (options.mode && options.mode !== mode) continue;
      for (const part of zone.modes[mode]?.parts ?? []) {
        if (part.materiau !== materiau) continue;
        const gisement = parId.get(part.gisement);
        if (!gisement) continue;
        resultats.push({ zone, mode, gisement, part_pct: part.part_pct, distance_km: options.distanceKm?.(zone) ?? null });
      }
    }
  }
  return resultats.sort(
    (a, b) => b.part_pct - a.part_pct || (a.distance_km ?? Infinity) - (b.distance_km ?? Infinity) || a.zone.id.localeCompare(b.zone.id),
  );
}

/** Ce qu'on récolte dans une zone pour un mode, de la plus grande part à la plus petite. */
export function contenuZone(p: PaquetGisements, zoneId: string, mode: ModeRecolte): { gisement: Gisement; part_pct: number }[] {
  const parId = new Map(p.gisements.map((g) => [g.id, g]));
  const zone = p.zones.find((z) => z.id === zoneId);
  return (zone?.modes[mode]?.parts ?? [])
    .map((part) => ({ gisement: parId.get(part.gisement)!, part_pct: part.part_pct }))
    .filter((x) => x.gisement);
}
