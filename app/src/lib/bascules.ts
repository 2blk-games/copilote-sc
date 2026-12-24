// Les bascules du vaisseau : l'état lu dans le jeu, le mot qui le dit et l'action du jeu derrière le
// bouton. Fonction pure, partagée par le panneau Commandes du PC et le panneau du téléphone.
import type { EtatDirect } from '@copilote/domaine';
import type { NomIcone } from '@copilote/ui';
import raccourcis from '../../../donnees/patchs/5.0.0/raccourcis.json';

export interface Bascule {
  id: string;
  nom: string;
  icone: NomIcone;
  /** Identifiant de l'action du jeu. */
  action: string;
  /** null quand le jeu ne transmet pas cet état. */
  allume: boolean | null;
  mot: string;
  /** L'état mérite un coup d'œil. */
  alerte?: boolean;
  /** L'action allume seulement : pas d'interrupteur dessiné, un second appui n'éteint rien. */
  sensUnique?: boolean;
}

const INCONNU = 'État non transmis';
const TRAIN = { rentre: 'Rentré', sortie: 'En sortie', sorti: 'Sorti', rentree: 'En rentrée' } as const;

export function bascules({ vaisseau: v, vol }: Pick<EtatDirect, 'vaisseau' | 'vol'>): Bascule[] {
  const c = raccourcis.commandes;
  const p = v?.portes;
  const pret = v?.energie ? v.energie.centrales && v.energie.moteurs : null;
  const eteint = pret === false && !!vol?.decouple;
  return [
    { id: 'feux', nom: 'Feux', icone: 'feux', action: c.feux, allume: v ? v.lumieres : null, mot: !v ? INCONNU : v.lumieres ? 'Allumés' : 'Éteints' },
    { id: 'train', nom: 'Train', icone: 'train', action: c.train, allume: vol?.train ? vol.train !== 'rentre' : null, mot: vol?.train ? TRAIN[vol.train] : INCONNU },
    // Le VTOL n'a pas d'état dans la télémétrie : sa case ne montre que le bouton.
    { id: 'vtol', nom: 'VTOL', icone: 'vtol', action: c.vtol, allume: null, mot: INCONNU },
    // Moteurs coupés, le jeu transmet « pas couplé » alors que le pilote n'a rien changé : la case le dit
    // au lieu d'annoncer « Découplé ». Comme pour les portes, l'appui demande un état précis.
    { id: 'couple', nom: 'Vol couplé', icone: 'couple', action: !vol || eteint ? c.couple.basculer : vol.decouple ? c.couple.coupler : c.couple.decoupler,
      allume: vol && !eteint ? !vol.decouple : null, mot: !vol ? INCONNU : eteint ? 'Moteurs éteints' : vol.decouple ? 'Découplé' : 'Couplé', alerte: !!vol?.decouple && !eteint },
    // Ouvrir et verrouiller sont deux actions du jeu. État connu : l'action exacte, pas la bascule, pour
    // que l'appui fasse toujours ce que la case annonce.
    { id: 'portes', nom: 'Portes', icone: 'portes', action: !p ? c.portes.basculer : p.ouvertes ? c.portes.fermer : c.portes.ouvrir, allume: p ? p.ouvertes : null,
      mot: !p ? INCONNU : p.ouvertes ? 'Ouvertes' : 'Fermées', alerte: !!p?.ouvertes && !!vol && !vol.atterri },
    { id: 'verrou', nom: 'Verrou', icone: 'verrou', action: !p ? c.verrou.basculer : p.verrouillees ? c.verrou.retirer : c.verrou.mettre, allume: p ? p.verrouillees : null,
      mot: !p ? INCONNU : p.verrouillees ? 'Verrouillées' : 'Sans verrou' },
    { id: 'pret', nom: 'Prêt au vol', icone: 'pret', action: c.pret, allume: pret, mot: pret == null ? INCONNU : pret ? 'Allumé' : 'En veille', sensUnique: true },
  ];
}
