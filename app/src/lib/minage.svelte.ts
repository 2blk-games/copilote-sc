// État du calculateur de minage : vaisseau choisi, équipement par vaisseau, dernière roche.
// Gardé dans le stockage local (partagé entre les fenêtres de l'app).
import paquetBrut from '../../../donnees/patchs/5.0.0/minage.json';
import { equipementOrigine, type PaquetMinage, type Tete } from '@copilote/minage';

export const paquet = paquetBrut as unknown as PaquetMinage;

const CLE = 'copilote.minage.v1';

interface EtatMinage {
  /** Vaisseau choisi à la main ; vide = celui de la télémétrie. */
  vaisseau: string;
  equipements: Record<string, Tete[]>;
  masse: number;
  resistance: number;
  instabilite: number;
  gadget: string;
  /** Lecture auto du panneau de scan à l'écran (choix du joueur). */
  lectureAuto: boolean;
  /** Les valeurs de la roche viennent de l'écran (effacées quand le panneau disparaît). */
  depuisEcran: boolean;
}

function lire(): EtatMinage {
  const defaut: EtatMinage = { vaisseau: '', equipements: {}, masse: 0, resistance: 0, instabilite: 0, gadget: '', lectureAuto: false, depuisEcran: false };
  try {
    return { ...defaut, ...JSON.parse(localStorage.getItem(CLE) ?? '{}') };
  } catch {
    return defaut;
  }
}

export const minage: EtatMinage = $state(lire());

export function enregistrerMinage() {
  localStorage.setItem(CLE, JSON.stringify(minage));
}

window.addEventListener('storage', (e) => {
  if (e.key === CLE) Object.assign(minage, lire());
});

export function equipement(vaisseau: string): Tete[] {
  const e = minage.equipements[vaisseau];
  const origine = equipementOrigine(paquet, vaisseau);
  return e && e.length === origine.length ? e : origine;
}

export function changerEquipement(vaisseau: string, tetes: Tete[]) {
  minage.equipements[vaisseau] = tetes;
  enregistrerMinage();
}
