// Tournée de transport : plusieurs contrats de livraison fusionnés en une suite d'arrêts.
// Fonctions pures. Les contrats sont saisis par le joueur (le jeu ne donne ni les lots ni les
// lieux d'un contrat) ; les distances viennent de la carte du patch, passées en fonction.

export interface Lot {
  id: string;
  marchandise: string;
  scu: number;
  /** Lieu de prise en charge et lieu de livraison, tels que le contrat les nomme. */
  de: string;
  vers: string;
  charge: boolean;
  livre: boolean;
}

export interface Contrat {
  id: string;
  nom: string;
  recompense: number;
  lots: Lot[];
}

export interface LotArret {
  contrat: string;
  lot: string;
  marchandise: string;
  scu: number;
}

export interface Arret {
  lieu: string;
  livrer: LotArret[];
  charger: LotArret[];
  /** SCU à bord en repartant. */
  scuApres: number;
  /** Distance depuis l'arrêt précédent (ou le départ), si la carte connaît les deux lieux. */
  km: number | null;
}

export interface Tournee {
  arrets: Arret[];
  /** Le plus de SCU à bord en même temps. */
  scuMax: number;
  /** Somme des distances connues ; null si aucune ne l'est. */
  km: number | null;
  recompense: number;
  /** Lots qui ne rentrent pas dans la soute, même vide. */
  tropGros: LotArret[];
  lotsRestants: number;
}

export interface OptionsTournee {
  depart?: string | null;
  /** Capacité de la soute en SCU ; sans elle, tout est chargé d'un coup. */
  capacite?: number | null;
  /** Distance en km entre deux lieux nommés, null si inconnue. */
  distance?: (de: string, vers: string) => number | null;
}

/** Deux noms désignent le même lieu sans tenir compte de la casse, des accents et des espaces en trop. */
export const cleLieu = (nom: string) => nom.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

export const contratFini = (c: Contrat) => c.lots.length > 0 && c.lots.every((l) => l.livre);

/**
 * Ordre conseillé des arrêts : à chaque pas, le lieu utile le plus proche (une livraison possible
 * ou un lot à charger qui rentre). Ce n'est pas le trajet le plus court prouvé, mais il respecte
 * toujours « charger avant de livrer » et la capacité de la soute.
 */
export function planifier(contrats: Contrat[], options: OptionsTournee = {}): Tournee {
  const capacite = options.capacite && options.capacite > 0 ? options.capacite : Infinity;
  const distance = options.distance ?? (() => null);
  type Tache = LotArret & { de: string; vers: string; aBord: boolean };
  const taches: Tache[] = [];
  const tropGros: LotArret[] = [];
  for (const c of contrats) {
    for (const l of c.lots) {
      if (l.livre || !l.vers.trim() || !(l.scu > 0)) continue;
      const ref = { contrat: c.id, lot: l.id, marchandise: l.marchandise, scu: l.scu };
      if (!l.charge && l.scu > capacite) tropGros.push(ref);
      else if (l.charge || l.de.trim()) taches.push({ ...ref, de: l.de, vers: l.vers, aBord: l.charge });
    }
  }
  const lotsRestants = taches.length + tropGros.length;
  let aBord = taches.filter((t) => t.aBord).reduce((s, t) => s + t.scu, 0);
  let scuMax = aBord;
  let ici = options.depart?.trim() || null;
  const arrets: Arret[] = [];
  let km: number | null = null;
  const noms = new Map<string, string>();
  const nomDe = (lieu: string) => noms.get(cleLieu(lieu)) ?? (noms.set(cleLieu(lieu), lieu.trim()), lieu.trim());

  while (taches.length) {
    // Lieux où il y a quelque chose à faire maintenant.
    const utiles = new Map<string, { livraisons: number; charges: number }>();
    for (const t of taches) {
      const cle = cleLieu(t.aBord ? t.vers : t.de);
      const u = utiles.get(cle) ?? { livraisons: 0, charges: 0 };
      if (t.aBord) u.livraisons++;
      else if (aBord + t.scu <= capacite) u.charges++;
      nomDe(t.aBord ? t.vers : t.de);
      if (u.livraisons || u.charges) utiles.set(cle, u);
    }
    if (!utiles.size) break; // soute pleine sans rien à livrer : ne peut pas arriver, garde-fou
    let choix: string | null = null;
    let meilleur = { d: Infinity, poids: 0 };
    for (const [cle, u] of utiles) {
      // Distance inconnue : après les lieux connus ; à égalité, là où il y a le plus à faire.
      const d = (ici ? (cleLieu(ici) === cle ? 0 : distance(ici, noms.get(cle)!)) : null) ?? Number.MAX_VALUE;
      const poids = u.livraisons * 2 + u.charges;
      if (d < meilleur.d || (d === meilleur.d && poids > meilleur.poids)) { meilleur = { d, poids }; choix = cle; }
    }
    const lieu = noms.get(choix!)!;
    const d = ici ? (cleLieu(ici) === choix ? 0 : distance(ici, lieu)) : null;
    if (d !== null) km = (km ?? 0) + d;
    const arret: Arret = { lieu, livrer: [], charger: [], scuApres: 0, km: d };
    for (let i = taches.length - 1; i >= 0; i--) {
      const t = taches[i];
      if (t.aBord && cleLieu(t.vers) === choix) {
        arret.livrer.unshift({ contrat: t.contrat, lot: t.lot, marchandise: t.marchandise, scu: t.scu });
        aBord -= t.scu;
        taches.splice(i, 1);
      }
    }
    for (const t of taches) {
      if (!t.aBord && cleLieu(t.de) === choix && aBord + t.scu <= capacite) {
        t.aBord = true;
        aBord += t.scu;
        arret.charger.push({ contrat: t.contrat, lot: t.lot, marchandise: t.marchandise, scu: t.scu });
      }
    }
    scuMax = Math.max(scuMax, aBord);
    arret.scuApres = aBord;
    arrets.push(arret);
    ici = lieu;
  }
  return {
    arrets,
    scuMax,
    km,
    recompense: contrats.filter((c) => !contratFini(c)).reduce((s, c) => s + (c.recompense || 0), 0),
    tropGros,
    lotsRestants,
  };
}
