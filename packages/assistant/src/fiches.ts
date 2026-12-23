// Les fiches de la recherche. La forme suit celle du paquet @copilote/encyclopedie (même `Fiche`),
// plus le genre « commande » qui reste ici.
import { aplatir, mots, noteMot } from './texte';

export type GenreFiche = 'objet' | 'vaisseau' | 'materiau' | 'lieu' | 'contrat' | 'plan' | 'commande';

export const NOMS_GENRES: Record<GenreFiche, string> = {
  objet: 'Objet', vaisseau: 'Vaisseau', materiau: 'Matériau', lieu: 'Lieu', contrat: 'Contrat', plan: 'Plan', commande: 'Commande',
};

export interface Fiche {
  /** Préfixé par le genre : `materiau:ouratite`, `lieu:<id de carte.json>`, `commande:<carte>/<action>`. */
  id: string;
  genre: GenreFiche;
  nom: string;
  nom_fr: string | null;
  sous_titre: string;
}

export interface Trouvee {
  fiche: Fiche;
  /** De 0 à 1 ; 1 = le nom exact. */
  note: number;
}

export interface OptionsRecherche {
  genres?: GenreFiche[];
  max?: number;
}

/** Une source de fiches : un paquet de données rendu cherchable. */
export interface Source {
  chercher(texte: string, options?: OptionsRecherche): Trouvee[];
  /** Le détail d'une fiche en objet compact, pour l'affichage et pour l'IA ; null si elle n'est pas d'ici. */
  lire(id: string): Record<string, unknown> | null;
}

interface Entree {
  fiche: Fiche;
  /** Noms complets aplatis (anglais, français, autres appellations). */
  noms: string[];
  mots: string[];
}

/** Index en mémoire sur une liste de fiches. Quelques milliers de fiches : un parcours suffit. */
export class Index {
  private readonly entrees: Entree[];
  private readonly parId = new Map<string, Fiche>();

  constructor(fiches: Iterable<Fiche & { autres?: (string | null | undefined)[] }>) {
    this.entrees = [];
    for (const f of fiches) {
      const { autres, ...fiche } = f;
      const noms = [...new Set([fiche.nom, fiche.nom_fr, ...(autres ?? [])].map(aplatir).filter(Boolean))];
      this.entrees.push({ fiche, noms, mots: [...new Set(noms.flatMap((n) => n.split(' ')))] });
      this.parId.set(fiche.id, fiche);
    }
  }

  get taille(): number {
    return this.entrees.length;
  }

  fiche(id: string): Fiche | undefined {
    return this.parId.get(id);
  }

  chercher(texte: string, { genres, max = 20 }: OptionsRecherche = {}): Trouvee[] {
    const cherche = aplatir(texte);
    const liste = mots(texte);
    if (!liste.length) return [];
    const trouvees: Trouvee[] = [];
    for (const e of this.entrees) {
      if (genres && !genres.includes(e.fiche.genre)) continue;
      const note = noter(cherche, liste, e);
      if (note > 0) trouvees.push({ fiche: e.fiche, note });
    }
    return trouvees
      .sort((a, b) => b.note - a.note || a.fiche.nom.length - b.fiche.nom.length || a.fiche.nom.localeCompare(b.fiche.nom))
      .slice(0, max);
  }
}

function noter(cherche: string, liste: string[], e: Entree): number {
  if (e.noms.includes(cherche)) return 1;
  // Tous les mots cherchés doivent se retrouver dans la fiche.
  let somme = 0;
  for (const m of liste) {
    let meilleur = 0;
    for (const w of e.mots) {
      const n = noteMot(m, w);
      if (n > meilleur) meilleur = n;
      if (meilleur === 1) break;
    }
    if (!meilleur) return 0;
    somme += meilleur;
  }
  const moyenne = somme / liste.length;
  // Un nom qui commence par le texte cherché passe devant ; un nom court est plus probable qu'un long.
  const debut = e.noms.some((n) => n.startsWith(cherche)) ? 0.08 : 0;
  const couverture = Math.min(1, liste.length / Math.max(1, e.noms[0].split(' ').length));
  return Math.min(0.99, moyenne * 0.8 + debut + couverture * 0.1);
}

/** Réunit plusieurs sources : les meilleures notes d'abord, une fiche par identifiant. */
export function reunir(sources: Source[]): Source {
  return {
    chercher(texte, options = {}) {
      const vues = new Set<string>();
      return sources
        .flatMap((s) => s.chercher(texte, { ...options, max: options.max ?? 20 }))
        .sort((a, b) => b.note - a.note)
        .filter((t) => !vues.has(t.fiche.id) && vues.add(t.fiche.id))
        .slice(0, options.max ?? 20);
    },
    lire(id) {
      for (const s of sources) {
        const d = s.lire(id);
        if (d) return d;
      }
      return null;
    },
  };
}
