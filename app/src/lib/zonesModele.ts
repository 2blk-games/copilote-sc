// Ce qui peut s'allumer sur un modèle : les parties du corps blessées, les systèmes du vaisseau en panne.
// Chaque sommet porte le numéro de sa zone (attribut `_systeme`) : écrit par la préparation pour un vaisseau
// (crates/modele3d, systemes.rs), déduit ici des os pour un personnage. 0 : ce sommet ne s'allume jamais.
import * as THREE from 'three';
import type { Alarmes, Energie, PartieCorps, Voyant } from '@copilote/domaine';

/** Même ordre que SYSTEMES dans systemes.rs. */
export const SYSTEMES = ['thr', 'wpn', 'shld', 'pwr', 'cool', 'qdrv', 'radr'] as const;
export const PARTIES = ['tete', 'torse', 'bras_gauche', 'bras_droit', 'jambe_gauche', 'jambe_droite'] as const satisfies readonly PartieCorps[];
export type Systeme = (typeof SYSTEMES)[number];
export type Zone = Systeme | PartieCorps;

/** Numéro d'une zone dans l'attribut des sommets. */
export const numero = (zone: Zone) => {
  const s = (SYSTEMES as readonly string[]).indexOf(zone);
  return 1 + (s >= 0 ? s : (PARTIES as readonly string[]).indexOf(zone));
};
/** Zones par modèle, le zéro compris : la taille du tableau envoyé à la carte graphique. */
export const NOMBRE_ZONES = 1 + Math.max(SYSTEMES.length, PARTIES.length);

export const NOMS_SYSTEMES: Record<Systeme, string> = {
  thr: 'Propulseurs', wpn: 'Armes', shld: 'Génér. de bouclier', pwr: 'Réacteurs', cool: 'Refroidisseurs', qdrv: 'Moteur quantique', radr: 'Radar',
};

/** 1 : à surveiller, 2 : sérieux, 3 : grave. */
export type Gravite = 1 | 2 | 3;

export interface Panne { systeme: Systeme; nom: string; gravite: Gravite | 0; mot: string }

const INTERRUPTEURS: Partial<Record<Systeme, keyof Energie>> = {
  thr: 'moteurs', wpn: 'armes', shld: 'generateursBoucliers', pwr: 'centrales', cool: 'refroidissement', radr: 'capteurs',
};
const MOTS: Partial<Record<Voyant, { gravite: Gravite | 0; mot: string }>> = {
  mineur: { gravite: 1, mot: 'Alerte' }, majeur: { gravite: 3, mot: 'Alerte grave' }, off: { gravite: 0, mot: 'Éteint' },
};

/** Les systèmes qui ne vont pas, le pire d'abord. La télémétrie juge un système entier, jamais une pièce.
 *  Un système que le joueur a coupé lui-même n'est pas une panne. */
export function pannes(alarmes: Alarmes | null, energie: Energie | null): Panne[] {
  if (!alarmes) return [];
  return SYSTEMES.flatMap((systeme) => {
    const m = MOTS[alarmes[systeme]];
    const cle = INTERRUPTEURS[systeme];
    if (!m || (m.gravite === 0 && (!energie || !cle || !energie[cle]))) return [];
    return [{ systeme, nom: NOMS_SYSTEMES[systeme], ...m }];
  }).sort((a, b) => b.gravite - a.gravite);
}

/** La partie du corps que porte un os, d'après son nom ; null s'il faut regarder l'os au-dessus. */
export function partieDeLOs(nom: string): PartieCorps | 'aucune' | null {
  if (/backpack|_anchor|^World$/i.test(nom)) return 'aucune';
  if (/^(Head|Neck|FACIAL|Helmet)|hair/i.test(nom)) return 'tete';
  const cote = /^(Left|Right)(.*)/.exec(nom);
  if (cote) {
    const suite = cote[1] === 'Left' ? 'gauche' : 'droit';
    if (/^(Shoulder|Arm|ForeArm|Hand|InHand|Finger|Thumb)/.test(cote[2])) return `bras_${suite}`;
    if (/^(UpLeg|Leg|Thigh|Foot|Toe|Ankle|Achil)/.test(cote[2])) return suite === 'gauche' ? 'jambe_gauche' : 'jambe_droite';
    return 'torse';
  }
  return /^(Spine|Hips)/.test(nom) ? 'torse' : null;
}

/** L'os au milieu de chaque partie : l'étiquette y accroche son trait. */
const OS_REPERES: Record<PartieCorps, string> = {
  tete: 'Head', torse: 'Spine2', bras_gauche: 'LeftForeArm', bras_droit: 'RightForeArm', jambe_gauche: 'LeftLeg', jambe_droite: 'RightLeg',
};

/** Écrit la partie du corps de chaque sommet d'un personnage articulé et rend l'os repère de chaque partie. */
export function marquerCorps(modele: THREE.Object3D): Map<Zone, THREE.Object3D> {
  const reperes = new Map<Zone, THREE.Object3D>();
  modele.traverse((o) => {
    const m = o as THREE.SkinnedMesh;
    if (!m.isSkinnedMesh) return;
    const parOs = m.skeleton.bones.map((os) => {
      for (let b: THREE.Object3D | null = os; b; b = b.parent) {
        const p = partieDeLOs(b.name);
        if (p) return p === 'aucune' ? 0 : numero(p);
      }
      return 0;
    });
    for (const partie of PARTIES) {
      const os = m.skeleton.bones.find((b) => b.name === OS_REPERES[partie]);
      if (os && !reperes.has(partie)) reperes.set(partie, os);
    }
    const { skinIndex: os, skinWeight: poids, position } = m.geometry.attributes;
    if (!os || !poids) return;
    const zones = new Uint8Array(position.count);
    for (let i = 0; i < zones.length; i++) {
      let fort = 0;
      for (let c = 1; c < 4; c++) if (poids.getComponent(i, c) > poids.getComponent(i, fort)) fort = c;
      zones[i] = parOs[os.getComponent(i, fort)] ?? 0;
    }
    m.geometry.setAttribute('_systeme', new THREE.BufferAttribute(zones, 1));
  });
  return reperes;
}
