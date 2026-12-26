// Réglages FOIP et suivi de la tête : ce que valent les réglages du joueur, ce qui empêche la webcam
// de marcher, et le réglage conseillé. Aucune valeur du jeu ici : tout vient du paquet du patch.

export interface Choix { valeur: number; nom: string }
export interface Reglage {
  /** Nom de l'attribut dans attributes.xml. */
  id: string;
  cvar: string;
  groupe: 'foip' | 'tete' | 'quand' | 'finesse';
  nom: string;
  type: 'bascule' | 'choix' | 'nombre';
  defaut: number;
  aide?: string;
  /** Le jeu écrit « désactiver pendant… » ; l'écran montre l'inverse, « suivre pendant… ». */
  inverse?: boolean;
  choix?: Choix[];
  min?: number;
  max?: number;
  pas?: number;
  unite?: string;
}
export interface PaquetVisage {
  version_jeu: string;
  camera_choisie: string;
  menu_jeu: string;
  webcam_conseillee: { format: string; largeur_legere: number; largeur_conseillee: number; hauteur_conseillee: number; ips: number };
  /** Réglages d'une webcam posée normalement. Ni la FOIP ni le suivi : les allumer est le choix du joueur. */
  conseil_webcam: Record<string, number>;
  actions: string[];
  reglages: Reglage[];
}
/** La dernière webcam ouverte par le jeu, lue dans Game.log. */
export interface CameraJeu { nom: string; largeur: number; hauteur: number; ips: number; format: string }
export type Valeurs = Record<string, number>;

/** Les valeurs du fichier, complétées par celles du jeu quand le fichier n'en dit rien. */
export function completer(paquet: PaquetVisage, lues: Valeurs): Valeurs {
  const v: Valeurs = {};
  for (const r of paquet.reglages) v[r.id] = Number.isFinite(lues[r.id]) ? lues[r.id] : r.defaut;
  return v;
}

/** Ce qui change entre deux jeux de valeurs. */
export function changements(avant: Valeurs, apres: Valeurs): Valeurs {
  return Object.fromEntries(Object.entries(apres).filter(([id, x]) => avant[id] !== x));
}

export interface Constat {
  id: 'foip' | 'rotation' | 'source' | 'camera' | 'camera_format' | 'camera_lourde';
  ton: 'danger' | 'attention' | 'info';
  titre: string;
  texte: string;
  /** Valeurs qui règlent le problème ; absent si ça se fait seulement dans le jeu. */
  correction?: Valeurs;
}

/** Ce que le joueur a allumé. `foip: null` : jamais choisi, le jeu garde son réglage d'origine (-1). */
export interface Allumes { foip: boolean | null; suivi: boolean }
export const allumes = (v: Valeurs): Allumes => ({
  foip: v.EnableFacewareSystemLive < 0 ? null : v.EnableFacewareSystemLive === 1,
  suivi: v.HeadtrackingToggle === 1,
});

/** Ce qu'il faut écrire pour allumer ou couper la FOIP ou le suivi de la tête. Le suivi par webcam a besoin de la FOIP. */
export function basculer(paquet: PaquetVisage, v: Valeurs, quoi: keyof Allumes, allumer: boolean): Valeurs {
  const webcam = paquet.conseil_webcam.HeadtrackingSource;
  const source = v.HeadtrackingSource || webcam;
  const voulu: Valeurs = quoi === 'foip'
    ? { EnableFacewareSystemLive: allumer ? 1 : 0, ...(!allumer && v.HeadtrackingSource === webcam ? { HeadtrackingToggle: 0 } : {}) }
    : { HeadtrackingToggle: allumer ? 1 : 0, ...(allumer ? { HeadtrackingSource: source, ...(source === webcam ? { EnableFacewareSystemLive: 1 } : {}) } : {}) };
  return changements(v, voulu);
}

/** Ce qui gêne ce que le joueur a allumé, du plus bloquant au moins gênant. Coupé est un choix, jamais un défaut. */
export function diagnostiquer(paquet: PaquetVisage, v: Valeurs, cameraChoisie: boolean, camera: CameraJeu | null): Constat[] {
  const c: Constat[] = [];
  const { foip, suivi } = allumes(v);
  const conseil = (id: string) => ({ [id]: paquet.conseil_webcam[id] });
  const nomChoix = (id: string) => paquet.reglages.find((r) => r.id === id)?.choix?.find((x) => x.valeur === v[id])?.nom ?? String(v[id]);
  const differe = (id: string) => v[id] !== paquet.conseil_webcam[id];
  const suiviWebcam = suivi && !differe('HeadtrackingSource');

  if (suivi && v.HeadtrackingSource === 0) c.push({
    id: 'source', ton: 'attention', titre: 'Le suivi est allumé, mais rien ne suit ta tête',
    texte: 'Pour regarder autour de toi avec la webcam, la source doit être la webcam (Faceware).',
    correction: conseil('HeadtrackingSource'),
  });
  if (suiviWebcam && foip === false) c.push({
    id: 'foip', ton: 'danger', titre: 'Le suivi est allumé, mais la FOIP est coupée',
    texte: 'Sans la FOIP, le jeu ne lit pas ton visage et la webcam ne peut pas suivre ta tête. Active la FOIP, ou coupe le suivi.',
  });
  // Rien d'allumé ne se sert de la webcam : ses réglages ne gênent personne.
  if (!foip && !suiviWebcam) return c;
  if (differe('FoIPCameraRotation')) c.push({
    id: 'rotation', ton: 'danger', titre: `Le jeu tourne l'image de ta webcam de ${nomChoix('FoIPCameraRotation')}`,
    texte: "Il cherche donc ton visage couché ou à l'envers, et risque de ne jamais le trouver. À garder seulement si ta webcam est vraiment posée de travers.",
    correction: conseil('FoIPCameraRotation'),
  });
  if (!cameraChoisie) c.push({
    id: 'camera', ton: 'danger', titre: 'Aucune webcam choisie dans le jeu',
    texte: `À faire une fois dans le jeu : ${paquet.menu_jeu}, ligne « Caméra ».`,
  });
  else if (camera) {
    const w = paquet.webcam_conseillee;
    const mieux = `Dans le jeu (${paquet.menu_jeu}), prends plutôt ${w.largeur_conseillee}x${w.hauteur_conseillee} à ${w.ips} images par seconde en ${w.format}.`;
    if (camera.largeur > w.largeur_legere) c.push({
      id: 'camera_lourde', ton: 'info', titre: `Ta webcam est réglée en ${camera.largeur}x${camera.hauteur}`,
      texte: `Le suivi du visage pèse sur le processeur, d'autant plus que l'image est grande. ${mieux}`,
    });
    else if (camera.format !== w.format) c.push({
      id: 'camera_format', ton: 'info', titre: `Ta webcam est réglée en ${camera.format}`, texte: `Le jeu conseille ${w.format}. ${mieux}`,
    });
  }
  return c;
}

export type Lumiere = 'sombre' | 'claire' | 'bonne';
/** Lumière moyenne d'une image RVBA (0 à 255). Seuils choisis par l'app, pas par le jeu. */
export function jugerLumiere(rvba: ArrayLike<number>): Lumiere {
  let somme = 0;
  const n = rvba.length / 4;
  for (let i = 0; i < rvba.length; i += 4) somme += 0.2126 * rvba[i] + 0.7152 * rvba[i + 1] + 0.0722 * rvba[i + 2];
  const m = n ? somme / n : 0;
  return m < 60 ? 'sombre' : m > 205 ? 'claire' : 'bonne';
}
