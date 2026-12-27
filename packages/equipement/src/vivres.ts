// Ce qui se mange et se boit dans le patch : faim et soif rendues, effets et leur durée.
// Les chiffres viennent du paquet `vivres.json` ; ce sont ceux que le jeu écrit dans la description des objets (NDR, HEI, Effects).

export interface EffetVivre { type: string; duree_s?: number }
export interface Vivre {
  id: string; nom: string; nom_fr: string | null; genre: 'boisson' | 'nourriture';
  faim: number; soif: number; bdl: number; effets: EffetVivre[]; fiche: string;
}
export interface PaquetVivres {
  meta: { version_jeu: string; lu_le: string; source: string; confiance: string; limites: string };
  vivres: Vivre[];
}

/** Les effets tels que le jeu les nomme en français dans la description des objets. */
export const EFFETS_VIVRES: Record<string, { nom: string; genant: boolean }> = {
  Hydrating: { nom: 'Hydratant', genant: false },
  Energizing: { nom: 'Énergisant', genant: false },
  Hypertrophic: { nom: 'Hypertrophiant', genant: false },
  HypoMetabolic: { nom: 'Hypométabolique', genant: false },
  CognitiveBoost: { nom: 'Stimulation cognitive', genant: false },
  ImmuneBoost: { nom: 'Stimulation immunitaire', genant: false },
  Dehydrating: { nom: 'Déshydratant', genant: true },
  HyperMetabolic: { nom: 'Hypermétabolique', genant: true },
  CognitiveImpair: { nom: 'Fonctions cognitives réduites', genant: true },
};

export const nomEffet = (type: string) => EFFETS_VIVRES[type]?.nom ?? type;
export const estGenant = (v: Vivre) => v.bdl > 0 || v.effets.some((e) => EFFETS_VIVRES[e.type]?.genant);

/** Les effets présents dans le paquet, les utiles d'abord. */
export function effetsConnus(paquet: PaquetVivres): string[] {
  const vus = [...new Set(paquet.vivres.flatMap((v) => v.effets.map((e) => e.type)))];
  return vus.sort((a, b) => Number(EFFETS_VIVRES[a]?.genant ?? false) - Number(EFFETS_VIVRES[b]?.genant ?? false) || nomEffet(a).localeCompare(nomEffet(b), 'fr'));
}

export interface FiltreVivres { genre?: '' | 'boisson' | 'nourriture'; effet?: string; sansGene?: boolean; texte?: string; tri?: 'faim' | 'soif' | 'duree' | 'nom' }

const sansAccent = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
/** La plus longue durée d'effet de l'objet, en secondes (0 si la fiche n'en donne pas). */
export const dureeEffets = (v: Vivre) => Math.max(0, ...v.effets.map((e) => e.duree_s ?? 0));

export function filtrerVivres(paquet: PaquetVivres, f: FiltreVivres = {}): Vivre[] {
  const t = sansAccent(f.texte ?? '').trim();
  const tri = f.tri ?? 'faim';
  return paquet.vivres
    .filter((v) => (!f.genre || v.genre === f.genre)
      && (!f.effet || v.effets.some((e) => e.type === f.effet))
      && (!f.sansGene || !estGenant(v))
      && (!t || sansAccent(`${v.nom} ${v.nom_fr ?? ''}`).includes(t)))
    .sort((a, b) =>
      tri === 'faim' ? b.faim - a.faim || b.soif - a.soif
      : tri === 'soif' ? b.soif - a.soif || b.faim - a.faim
      : tri === 'duree' ? dureeEffets(b) - dureeEffets(a) || b.faim - a.faim
      : (a.nom_fr ?? a.nom).localeCompare(b.nom_fr ?? b.nom, 'fr'));
}
