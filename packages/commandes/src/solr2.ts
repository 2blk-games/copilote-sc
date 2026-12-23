// Le Thrustmaster SOL-R 2 tel que Windows le voit : chaque commande physique, son numéro de bouton
// ou d'axe DirectInput, et sa place sur le schéma de l'écran Commandes.
// Numéros relevés le 22/12/2026 dans un profil Joystick Gremlin pour deux SOL-R 2 (les deux sticks
// portent les mêmes numéros). Le schéma est un plan simplifié, pas un dessin à l'échelle.

export type Forme = 'chapeau' | 'bouton' | 'gachette' | 'bascule' | 'molette' | 'ministick' | 'encodeur' | 'selecteur' | 'axe';

export interface Partie {
  id: string;
  /** Ce que le joueur fait : « vers le haut », « 1er cran »… */
  nom: string;
  /** Signe court affiché devant l'action. */
  glyphe: string;
  genre: 'bouton' | 'axe';
  numero: number;
  /** Axe lu comme un bouton en butée (mini-stick en couche Modificateur). */
  butee?: -1 | 1;
}

export interface Controle {
  id: string;
  nom: string;
  zone: 'manche' | 'socle';
  forme: Forme;
  parties: Partie[];
  /** Centre sur le schéma du stick gauche (repère 300 × 620) ; `miroir` : symétrique sur le stick droit. */
  x: number;
  y: number;
  miroir?: boolean;
  /** Colonne d'étiquettes où la carte de la commande se range. */
  colonne: 'g' | 'd';
}

const b = (id: string, nom: string, glyphe: string, numero: number): Partie => ({ id, nom, glyphe, genre: 'bouton', numero });
const a = (id: string, nom: string, glyphe: string, numero: number, butee?: -1 | 1): Partie => ({ id, nom, glyphe, genre: 'axe', numero, ...(butee ? { butee } : {}) });
const croix = (n: number): Partie[] => [b('haut', 'vers le haut', '↑', n + 2), b('gauche', 'vers la gauche', '←', n + 1), b('droite', 'vers la droite', '→', n + 3), b('bas', 'vers le bas', '↓', n + 4), b('appui', 'appui au centre', '●', n)];
const bascule = (haut: number, bas: number): Partie[] => [b('haut', 'vers le haut', '↑', haut), b('bas', 'vers le bas', '↓', bas)];

export const SOLR2: Controle[] = [
  // Manche, de haut en bas
  { id: 'ministick', nom: 'Mini-stick', zone: 'manche', forme: 'ministick', x: 150, y: 52, colonne: 'd', parties: [
    a('x', 'gauche / droite', '↔', 4), a('y', 'haut / bas', '↕', 5),
    a('haut', 'poussé en haut', '↑', 5, -1), a('gauche', 'poussé à gauche', '←', 4, -1), a('droite', 'poussé à droite', '→', 4, 1), a('bas', 'poussé en bas', '↓', 5, 1),
  ] },
  { id: 'chapeau30', nom: 'Chapeau gauche', zone: 'manche', forme: 'chapeau', x: 92, y: 84, colonne: 'g', parties: croix(30) },
  { id: 'chapeau40', nom: 'Chapeau droit', zone: 'manche', forme: 'chapeau', x: 208, y: 84, colonne: 'd', parties: croix(40) },
  { id: 'bouton35', nom: 'Bouton 35', zone: 'manche', forme: 'bouton', x: 66, y: 148, miroir: true, colonne: 'g', parties: [b('appui', 'appui', '●', 35)] },
  { id: 'molette', nom: 'Molette', zone: 'manche', forme: 'molette', x: 98, y: 152, miroir: true, colonne: 'g', parties: [b('haut', 'vers le haut', '↑', 37), b('bas', 'vers le bas', '↓', 38), b('appui', 'appui', '●', 36)] },
  { id: 'bouton39', nom: 'Bouton 39', zone: 'manche', forme: 'bouton', x: 130, y: 148, miroir: true, colonne: 'g', parties: [b('appui', 'appui', '●', 39)] },
  { id: 'rapide', nom: 'Gâchette rapide', zone: 'manche', forme: 'bascule', x: 196, y: 172, miroir: true, colonne: 'd', parties: bascule(27, 26) },
  { id: 'gachette', nom: 'Gâchette', zone: 'manche', forme: 'gachette', x: 196, y: 214, miroir: true, colonne: 'd', parties: [b('cran1', '1er cran', '①', 24), b('cran2', '2e cran', '②', 25)] },
  { id: 'bouton29', nom: 'Bouton 29', zone: 'manche', forme: 'bouton', x: 112, y: 232, miroir: true, colonne: 'g', parties: [b('appui', 'appui', '●', 29)] },
  { id: 'petitdoigt', nom: 'Levier du petit doigt', zone: 'manche', forme: 'gachette', x: 186, y: 270, miroir: true, colonne: 'd', parties: [b('appui', 'appui', '●', 28)] },
  { id: 'manche', nom: 'Manche', zone: 'manche', forme: 'axe', x: 150, y: 306, colonne: 'g', parties: [a('x', 'gauche / droite', '↔', 1), a('y', 'avant / arrière', '↕', 2), a('torsion', 'torsion', '⟳', 6)] },
  // Socle
  { id: 'inter1', nom: 'Interrupteur 1', zone: 'socle', forme: 'bascule', x: 48, y: 398, colonne: 'g', parties: bascule(1, 2) },
  { id: 'inter2', nom: 'Interrupteur 2', zone: 'socle', forme: 'bascule', x: 84, y: 398, colonne: 'g', parties: bascule(3, 4) },
  { id: 'inter3', nom: 'Interrupteur 3', zone: 'socle', forme: 'bascule', x: 216, y: 398, colonne: 'd', parties: bascule(14, 15) },
  { id: 'inter4', nom: 'Interrupteur 4', zone: 'socle', forme: 'bascule', x: 252, y: 398, colonne: 'd', parties: bascule(12, 13) },
  { id: 'gaz', nom: 'Manette des gaz', zone: 'socle', forme: 'axe', x: 150, y: 430, colonne: 'd', parties: [a('z', 'avant / arrière', '↕', 3)] },
  { id: 'bouton5', nom: 'Bouton 5', zone: 'socle', forme: 'bouton', x: 48, y: 452, colonne: 'g', parties: [b('appui', 'appui', '●', 5)] },
  { id: 'bouton6', nom: 'Bouton 6', zone: 'socle', forme: 'bouton', x: 84, y: 452, colonne: 'g', parties: [b('appui', 'appui', '●', 6)] },
  { id: 'bouton7', nom: 'Bouton 7', zone: 'socle', forme: 'bouton', x: 48, y: 488, colonne: 'g', parties: [b('appui', 'appui', '●', 7)] },
  { id: 'bouton8', nom: 'Bouton 8', zone: 'socle', forme: 'bouton', x: 84, y: 488, colonne: 'g', parties: [b('appui', 'appui', '●', 8)] },
  { id: 'bouton17', nom: 'Bouton 17', zone: 'socle', forme: 'bouton', x: 216, y: 452, colonne: 'd', parties: [b('appui', 'appui', '●', 17)] },
  { id: 'bouton16', nom: 'Bouton 16', zone: 'socle', forme: 'bouton', x: 252, y: 452, colonne: 'd', parties: [b('appui', 'appui', '●', 16)] },
  { id: 'bouton19', nom: 'Bouton 19', zone: 'socle', forme: 'bouton', x: 216, y: 488, colonne: 'd', parties: [b('appui', 'appui', '●', 19)] },
  { id: 'bouton18', nom: 'Bouton 18', zone: 'socle', forme: 'bouton', x: 252, y: 488, colonne: 'd', parties: [b('appui', 'appui', '●', 18)] },
  { id: 'encodeur', nom: 'Molette crantée', zone: 'socle', forme: 'encodeur', x: 112, y: 548, colonne: 'g', parties: [b('droite', 'tournée à droite', '↻', 9), b('gauche', 'tournée à gauche', '↺', 10), b('appui', 'appui', '●', 11)] },
  { id: 'selecteur', nom: 'Sélecteur 4 positions', zone: 'socle', forme: 'selecteur', x: 188, y: 548, colonne: 'd', parties: [b('p1', 'position 1', '1', 20), b('p2', 'position 2', '2', 21), b('p3', 'position 3', '3', 22), b('p4', 'position 4', '4', 23)] },
  { id: 'reglages', nom: 'Curseur et cadran', zone: 'socle', forme: 'axe', x: 150, y: 590, colonne: 'g', parties: [a('curseur', 'curseur', '↕', 7), a('cadran', 'cadran', '⟳', 8)] },
];

/** Nom d'un axe vJoy dans les fichiers du jeu : 1 → x … 8 → slider2. */
export const AXES_JEU = ['x', 'y', 'z', 'rotx', 'roty', 'rotz', 'slider1', 'slider2'] as const;
