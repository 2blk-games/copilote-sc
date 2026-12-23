// Partage des gains entre équipiers. Fonction pure : aucune valeur de jeu, tout est saisi.
// Les montants sont des aUEC entiers ; ce que l'arrondi laisse revient à celui qui tient la caisse.

export interface Membre {
  nom: string;
  /** Poids dans le partage : 1 = une part, 2 = deux parts, 0 = ne touche rien. */
  parts: number;
}

export interface LignePartage {
  nom: string;
  parts: number;
  montant: number;
  /** Ce que la caisse doit lui virer (0 pour celui qui tient la caisse). */
  aVirer: number;
}

export interface Partage {
  aPartager: number;
  lignes: LignePartage[];
  /** aUEC que l'arrondi n'a pas distribués, déjà ajoutés à la ligne de la caisse. */
  reste: number;
}

/**
 * `gains` : ce que la sortie a rapporté ; `frais` : ce qu'on rembourse d'abord (carburant,
 * réparations, mise de départ) à celui qui a payé, ici la caisse. `caisse` : rang du membre
 * qui a reçu l'argent dans le jeu.
 */
export function partager(gains: number, frais: number, membres: Membre[], caisse = 0): Partage {
  const aPartager = Math.max(0, Math.floor(gains - Math.max(0, frais)));
  const total = membres.reduce((s, m) => s + Math.max(0, m.parts), 0);
  if (!membres.length || total <= 0) return { aPartager, lignes: membres.map((m) => ({ nom: m.nom, parts: m.parts, montant: 0, aVirer: 0 })), reste: aPartager };
  const lignes = membres.map((m) => ({ nom: m.nom, parts: Math.max(0, m.parts), montant: Math.floor((aPartager * Math.max(0, m.parts)) / total), aVirer: 0 }));
  const reste = aPartager - lignes.reduce((s, l) => s + l.montant, 0);
  const c = lignes[caisse] ? caisse : 0;
  lignes[c].montant += reste;
  lignes.forEach((l, i) => (l.aVirer = i === c ? 0 : l.montant));
  return { aPartager, lignes, reste };
}
