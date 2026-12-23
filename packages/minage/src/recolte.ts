// Récolte au sol, à la main et au ROC : quelles gemmes, et ce que vaut chaque planète ou lune.
// Les parts viennent du paquet donnees/patchs/<version>/gisements.json ; les prix de vente sont fournis
// par l'app (relevés des joueurs), jamais codés ici.
import type { ModeRecolte, PaquetGisements, ZoneGisements } from './gisements';

export type ModeAuSol = Extract<ModeRecolte, 'main' | 'roc'>;

export interface GemmeAuSol {
  /** Identifiant du matériau dans le paquet (« hadanite »). */
  id: string;
  /** Nom à afficher : français s'il existe, sinon celui du jeu. */
  nom: string;
  /** Nom du jeu en anglais, celui que les sites de prix utilisent. */
  nom_jeu: string;
}

/** Les gemmes d'un mode, par ordre alphabétique. */
export function gemmesAuSol(p: PaquetGisements, mode: ModeAuSol): GemmeAuSol[] {
  const parId = new Map<string, GemmeAuSol>();
  for (const g of p.gisements) {
    if (g.mode !== mode || parId.has(g.materiau)) continue;
    parId.set(g.materiau, { id: g.materiau, nom: g.nom_fr ?? g.nom ?? g.materiau, nom_jeu: g.nom ?? g.materiau });
  }
  return [...parId.values()].sort((a, b) => a.id.localeCompare(b.id));
}

/**
 * Le prix à retenir pour une gemme : la médiane des meilleurs acheteurs (cinq par défaut),
 * pour qu'un seul relevé très haut ne fausse pas le classement. null sans acheteur.
 */
export function prixDeReference(prixDeVente: readonly number[], garder = 5): number | null {
  const meilleurs = prixDeVente.filter((x) => x > 0).sort((a, b) => b - a).slice(0, garder).sort((a, b) => a - b);
  return meilleurs.length ? meilleurs[Math.floor(meilleurs.length / 2)] : null;
}

export interface PartEvaluee {
  materiau: string;
  /** Part des gisements du mode sur cet astre : ni une densité, ni une position. */
  part_pct: number;
  /** Prix de vente d'un SCU, null si l'app n'en a pas. */
  prix: number | null;
}

export interface AstreEvalue {
  zone: ZoneGisements;
  /** De la plus grande part à la plus petite, parts nulles écartées. */
  parts: PartEvaluee[];
  /** Valeur moyenne d'un SCU ramassé ici, si chaque gisement donne autant ; null si aucun prix. */
  valeur: number | null;
  /** Part de la récolte qui a un prix (100 quand tout est chiffré). */
  chiffre_pct: number;
  /** La gemme la plus chère présente ici, même rare ; null si aucun prix. */
  plus_chere: PartEvaluee | null;
}

/**
 * Les planètes et lunes où le mode existe, de la plus rentable à la moins rentable.
 * `prix` : prix de vente d'un SCU par identifiant de matériau.
 */
export function evaluerAstres(
  p: PaquetGisements,
  mode: ModeAuSol,
  prix: ReadonlyMap<string, number>,
  systemes?: readonly string[],
): AstreEvalue[] {
  const astres: AstreEvalue[] = [];
  for (const zone of p.zones) {
    if (zone.genre !== 'astre' || (systemes && !systemes.includes(zone.systeme))) continue;
    const parts = (zone.modes[mode]?.parts ?? [])
      .filter((x) => x.part_pct > 0)
      .map((x) => ({ materiau: x.materiau, part_pct: x.part_pct, prix: prix.get(x.materiau) ?? null }))
      .sort((a, b) => b.part_pct - a.part_pct || a.materiau.localeCompare(b.materiau));
    if (!parts.length) continue;
    const chiffrees = parts.filter((x) => x.prix !== null);
    astres.push({
      zone,
      parts,
      valeur: chiffrees.length ? chiffrees.reduce((s, x) => s + (x.part_pct / 100) * (x.prix as number), 0) : null,
      chiffre_pct: chiffrees.reduce((s, x) => s + x.part_pct, 0),
      plus_chere: chiffrees.reduce<PartEvaluee | null>((m, x) => (!m || (x.prix as number) > (m.prix as number) ? x : m), null),
    });
  }
  return astres.sort((a, b) => (b.valeur ?? -1) - (a.valeur ?? -1) || a.zone.id.localeCompare(b.zone.id));
}
