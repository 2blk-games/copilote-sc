// Gemmes à ramasser au sol : qui les achète, et ce que l'astre où l'on est peut donner. Fonctions pures,
// partagées par l'écran « À pied et au ROC » et par la page Minage du téléphone.
import { gemmesAuSol, normaliser, prixDeReference, type AstreEvalue, type PaquetGisements } from '@copilote/minage';
import { allowed, type UexTerminal } from '@copilote/trading';

export interface Acheteur { t: UexTerminal; prix: number; heures: number }

interface Marche {
  comms: Map<unknown, { id: number; name: string }>;
  terms: Map<number, UexTerminal>;
  prices: { id_commodity: number; id_terminal: number; price_sell: number; date_modified: number }[];
}

/** Les acheteurs de chaque gemme dans les zones autorisées, le mieux payé d'abord. */
export function acheteursSol(paquet: PaquetGisements | null, d: Marche | null | undefined, zones: { zone: number; gate: boolean }, maintenant: number): Map<string, Acheteur[]> {
  const parGemme = new Map<string, Acheteur[]>();
  if (!paquet || !d) return parGemme;
  const idParNom = new Map([...d.comms.values()].map((c) => [normaliser(c.name), c.id]));
  for (const m of ['main', 'roc'] as const) {
    for (const g of gemmesAuSol(paquet, m)) {
      const id = idParNom.get(normaliser(g.nom_jeu));
      if (id == null) continue;
      const liste: Acheteur[] = [];
      for (const p of d.prices) {
        if (p.id_commodity !== id || !(p.price_sell > 0)) continue;
        const t = d.terms.get(p.id_terminal);
        if (t && allowed(t, { ...zones, auto: false })) liste.push({ t, prix: p.price_sell, heures: Math.max(0, (maintenant / 1000 - p.date_modified) / 3600) });
      }
      if (liste.length) parGemme.set(g.id, liste.sort((a, b) => b.prix - a.prix || a.heures - b.heures));
    }
  }
  return parGemme;
}

export const prixSol = (acheteurs: Map<string, Acheteur[]>) =>
  new Map([...acheteurs].flatMap(([id, l]) => { const p = prixDeReference(l.map((a) => a.prix)); return p == null ? [] : [[id, p] as const]; }));

/** L'astre où se trouve le joueur, d'après le chemin du lieu en direct. */
export function astreIci(astres: AstreEvalue[], chemin: string[], titre: (a: AstreEvalue) => string): AstreEvalue | null {
  const noms = new Set(chemin.map((x) => x.toLowerCase()));
  return noms.size ? astres.find((a) => noms.has(titre(a).toLowerCase())) ?? null : null;
}

/** Ce que le téléphone montre au volant d'un ROC : les gemmes de l'astre, la plus chère d'abord. */
export interface RecolteIci { astre: string; gemmes: { nom: string; part: number; prix: number | null; ou: string | null }[] }

export function recolteIci(astre: AstreEvalue | null, titre: string, nom: (id: string) => string, acheteurs: Map<string, Acheteur[]>): RecolteIci | null {
  if (!astre) return null;
  return {
    astre: titre,
    gemmes: astre.parts.slice().sort((a, b) => (b.prix ?? -1) - (a.prix ?? -1) || b.part_pct - a.part_pct)
      .map((x) => { const a = acheteurs.get(x.materiau)?.[0]; return { nom: nom(x.materiau), part: x.part_pct / 100, prix: a?.prix ?? null, ou: a?.t.nickname ?? null }; }),
  };
}
