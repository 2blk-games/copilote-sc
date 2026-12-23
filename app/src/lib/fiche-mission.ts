// Le lien entre une mission (paquet missions) et l'endroit où trouver ce qu'elle demande (paquet
// encyclopedie) : les deux paquets ne se connaissent pas, l'app les réunit. Fonctions pures.
import { aDesHomonymes, normaliser, ouTrouver, ouTrouverObjet, type Index, type Trouvaille } from '@copilote/encyclopedie';
import type { Demande } from '@copilote/missions';

export interface Sources {
  boutiques: Trouvaille[];
  butin: Trouvaille[];
  gisements: Trouvaille[];
  /** Missions qui donnent cet objet en récompense. */
  missions: string[];
  /** Un autre objet du jeu porte le même nom et ne conviendrait pas. */
  piege: boolean;
  /** La fiche à ouvrir dans l'Encyclopédie. */
  fiche: string | null;
}

const RIEN: Sources = { boutiques: [], butin: [], gisements: [], missions: [], piege: false, fiche: null };
/** « Iron (Ore) » et « Raw Silicon » dans les gisements, « Iron » et « Silicon » dans les missions. */
const sansEtat = (nom: string) => normaliser(nom).replace(/^raw | (ore|raw|r)$/g, '');

const MATERIAUX = new WeakMap<Index, Map<string, string>>();
function materiau(index: Index, nom: string | undefined): string | null {
  if (!nom) return null;
  let noms = MATERIAUX.get(index);
  if (!noms) MATERIAUX.set(index, (noms = new Map(index.fiches.filter((f) => f.genre === 'materiau').map((f) => [sansEtat(f.nom), f.id]))));
  return noms.get(sansEtat(nom)) ?? null;
}

/** Les missions du jeu dont la récompense contient cet objet, par nom anglais. */
function recompenses(index: Index, nom: string | undefined): string[] {
  if (!nom) return [];
  const cle = normaliser(nom);
  const titres = (index.sources.missions?.contrats ?? []).filter((c) => !c.sans_titre && c.objets?.some((o) => normaliser(o.nom) === cle)).map((c) => c.titre_fr ?? c.titre);
  return [...new Set(titres)];
}

const par = (l: Trouvaille[], genre: Trouvaille['genre']) => l.filter((t) => t.genre === genre && (genre !== 'boutique' || t.prix));

/** Où trouver ce qu'une ligne de la mission demande. Un choix entre plusieurs lots se demande lot par lot. */
export function sourcesDe(index: Index, x: Demande): Sources {
  if (x.objet) {
    const l = ouTrouverObjet(index, x.objet);
    // Une plante est à la fois un objet et un « gisement » à cueillir.
    const m = materiau(index, x.nom);
    return {
      boutiques: par(l, 'boutique'), butin: par(l, 'butin'), gisements: m ? par(ouTrouver(index, m), 'gisement') : [],
      missions: recompenses(index, x.nom), piege: aDesHomonymes(index, x.objet), fiche: index.parUuid.get(x.objet) ?? m,
    };
  }
  if (x.famille) {
    // N'importe quel objet de la famille convient : on garde le moins cher de chaque boutique.
    const parBoutique = new Map<string, Trouvaille>();
    for (const uuid of x.famille) {
      const fiche = index.parId.get(index.parUuid.get(uuid) ?? '')?.fiche;
      for (const t of par(ouTrouverObjet(index, uuid), 'boutique')) {
        const avant = parBoutique.get(t.lieuId);
        if (!avant || t.prix! < avant.prix!) parBoutique.set(t.lieuId, { ...t, nom: fiche ? `${t.nom} (${fiche.nom_fr ?? fiche.nom})` : t.nom });
      }
    }
    return { ...RIEN, boutiques: [...parBoutique.values()].sort((a, b) => a.prix! - b.prix!) };
  }
  const m = materiau(index, x.nom);
  return m ? { ...RIEN, gisements: par(ouTrouver(index, m), 'gisement'), fiche: m } : RIEN;
}

/* ---------- Un arrêt pour plusieurs achats ---------- */

export interface Arret {
  /** « Stanton · microTech · Port Tressler » : le lieu du terminal, tel qu'UEX le donne. */
  lieu: string;
  /** Le lieu seul : « Port Tressler ». */
  nom: string;
  achats: { rang: number; boutique: string; prix: number }[];
  /** Distance de vol depuis le joueur ; null quand on ne sait pas. */
  km: number | null;
}

export const nomLieu = (lieu: string) => lieu.split(' · ').at(-1)!;

/** Tous les lieux qui vendent au moins un des besoins, du plus utile au moins utile. */
export function arretsPossibles(besoins: { rang: number; boutiques: Trouvaille[] }[], km: (nom: string) => number | null): Arret[] {
  const parLieu = new Map<string, Arret>();
  for (const { rang, boutiques } of besoins)
    for (const b of boutiques) {
      if (!b.detail || !b.prix) continue;
      const a = parLieu.get(b.detail) ?? { lieu: b.detail, nom: nomLieu(b.detail), achats: [], km: km(nomLieu(b.detail)) };
      parLieu.set(b.detail, a);
      const deja = a.achats.find((x) => x.rang === rang);
      if (!deja) a.achats.push({ rang, boutique: b.nom, prix: b.prix });
      else if (b.prix < deja.prix) Object.assign(deja, { boutique: b.nom, prix: b.prix });
    }
  const total = (a: Arret) => a.achats.reduce((s, x) => s + x.prix, 0);
  return [...parLieu.values()].sort((a, b) => b.achats.length - a.achats.length || (a.km ?? Infinity) - (b.km ?? Infinity) || total(a) - total(b) || a.nom.localeCompare(b.nom, 'fr'));
}

/** Le moins d'arrêts possible pour tout acheter (à chaque fois celui qui couvre le plus de besoins restants). */
export function tourneeAchats(besoins: { rang: number; boutiques: Trouvaille[] }[], km: (nom: string) => number | null): Arret[] {
  let reste = besoins.filter((b) => b.boutiques.length);
  const tournee: Arret[] = [];
  while (reste.length) {
    const [a] = arretsPossibles(reste, km);
    if (!a) break;
    tournee.push(a);
    reste = reste.filter((b) => !a.achats.some((x) => x.rang === b.rang));
  }
  return tournee;
}
