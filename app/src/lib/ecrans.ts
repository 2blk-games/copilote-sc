// Les écrans du tableau de bord et leurs panneaux. Un panneau est une vue indépendante : il peut
// être masqué sur un écran ou détaché dans sa propre fenêtre (toutes lisent le même état).
import type { Component } from 'svelte';
import PanneauLieu from '../panneaux/PanneauLieu.svelte';
import PanneauMission from '../panneaux/PanneauMission.svelte';
import PanneauQuantum from '../panneaux/PanneauQuantum.svelte';
import PanneauSolde from '../panneaux/PanneauSolde.svelte';
import PanneauVaisseau from '../panneaux/PanneauVaisseau.svelte';
import PanneauCoque from '../panneaux/PanneauCoque.svelte';
import PanneauArmes from '../panneaux/PanneauArmes.svelte';
import PanneauDefense from '../panneaux/PanneauDefense.svelte';
import PanneauEnergie from '../panneaux/PanneauEnergie.svelte';
import PanneauCommandes from '../panneaux/PanneauCommandes.svelte';
import PanneauJournal from '../panneaux/PanneauJournal.svelte';
import PanneauVol from '../panneaux/PanneauVol.svelte';
import PanneauPied from '../panneaux/PanneauPied.svelte';
import PanneauActions from '../panneaux/PanneauActions.svelte';
import PanneauMinage from '../panneaux/PanneauMinage.svelte';
import PanneauHangars from '../panneaux/PanneauHangars.svelte';
import PanneauRadar from '../panneaux/PanneauRadar.svelte';
import PanneauCommerce from '../panneaux/PanneauCommerce.svelte';
import PanneauHologramme from '../panneaux/PanneauHologramme.svelte';
import PanneauCarte from '../panneaux/PanneauCarte.svelte';
import PanneauGains from '../panneaux/PanneauGains.svelte';
import PanneauMinuteurs from '../panneaux/PanneauMinuteurs.svelte';
import PanneauTournee from '../panneaux/PanneauTournee.svelte';
import PanneauSituation from '../panneaux/PanneauSituation.svelte';

export interface Panneau {
  id: string;
  nom: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  composant: Component<any>;
  /** Réglages passés au composant (ex. la version courte d'un panneau). */
  props?: Record<string, unknown>;
}

export const PANNEAUX: Record<string, Panneau> = {
  situation: { id: 'situation', nom: 'Où tu es', composant: PanneauSituation },
  lieu: { id: 'lieu', nom: 'Lieu', composant: PanneauLieu },
  mission: { id: 'mission', nom: 'Mission suivie', composant: PanneauMission },
  gains: { id: 'gains', nom: 'À gagner', composant: PanneauGains },
  minuteurs: { id: 'minuteurs', nom: 'Minuteurs', composant: PanneauMinuteurs },
  hangars: { id: 'hangars', nom: 'Hangars exécutifs', composant: PanneauHangars },
  tournee: { id: 'tournee', nom: 'Tournée', composant: PanneauTournee },
  quantum: { id: 'quantum', nom: 'Quantum', composant: PanneauQuantum },
  solde: { id: 'solde', nom: 'Solde', composant: PanneauSolde },
  vaisseau: { id: 'vaisseau', nom: 'Vaisseau', composant: PanneauVaisseau },
  coque: { id: 'coque', nom: 'Coque et boucliers', composant: PanneauCoque },
  armes: { id: 'armes', nom: 'Armes', composant: PanneauArmes },
  defense: { id: 'defense', nom: 'Leurres et brouilleurs', composant: PanneauDefense },
  energie: { id: 'energie', nom: 'Énergie', composant: PanneauEnergie },
  commandes: { id: 'commandes', nom: 'Commandes', composant: PanneauCommandes },
  journal: { id: 'journal', nom: 'Journal', composant: PanneauJournal },
  vol: { id: 'vol', nom: 'Instruments de vol', composant: PanneauVol },
  pied: { id: 'pied', nom: 'Vitaux', composant: PanneauPied },
  actions: { id: 'actions', nom: 'Actions', composant: PanneauActions },
  minage: { id: 'minage', nom: 'Casse de roche', composant: PanneauMinage },
  radar: { id: 'radar', nom: 'Radar de minage', composant: PanneauRadar },
  hologramme: { id: 'hologramme', nom: 'Hologramme', composant: PanneauHologramme },
  carte: { id: 'carte', nom: 'Carte', composant: PanneauCarte },
  commerce: { id: 'commerce', nom: 'Cargaison', composant: PanneauCommerce },
};

/** Un écran : une pièce au centre, des tuiles à gauche et à droite, une rangée en bas.
 *  Sans pièce centrale, les panneaux de `bas` prennent toute la largeur. */
export interface Ecran {
  id: string;
  nom: string;
  /** Un bandeau sur toute la largeur, au-dessus du reste. */
  haut?: string;
  /** Le panneau posé au centre. */
  centre?: string;
  gauche?: string[];
  droite?: string[];
  bas?: string[];
  /** L'écran remplit la fenêtre comme un tableau de bord : colonnes étirées, rangée du bas de hauteur fixe. */
  plein?: boolean;
  /** Le centre se cale en haut de sa colonne, comme les tuiles voisines (sinon il est centré en hauteur). */
  hautColonnes?: boolean;
  /** Largeurs relatives des panneaux de `bas` (valeur CSS de `grid-template-columns`). */
  basColonnes?: string;
}

export const ECRANS: Ecran[] = [
  { id: 'general', nom: 'Général', haut: 'situation', centre: 'vaisseau', gauche: ['mission', 'gains', 'quantum'], droite: ['solde', 'journal'], hautColonnes: true },
  {
    id: 'vol', nom: 'Vol', plein: true, centre: 'hologramme', gauche: ['vol'], droite: ['coque', 'armes', 'defense'],
    bas: ['energie', 'commandes', 'journal', 'mission'], basColonnes: '500fr 392fr 324fr 328fr',
  },
  { id: 'pied', nom: 'À pied', centre: 'pied', bas: ['mission', 'lieu', 'solde'] },
  { id: 'minage', nom: 'Minage', bas: ['minage'], gauche: ['coque'], droite: ['radar', 'lieu'] },
  { id: 'trading', nom: 'Trading', centre: 'journal', gauche: ['commerce', 'lieu', 'quantum'], droite: ['solde', 'gains', 'mission'], hautColonnes: true },
  { id: 'carte', nom: 'Carte', bas: ['carte'] },
  { id: 'actions', nom: 'Actions', bas: ['actions'] },
  { id: 'session', nom: 'Session', centre: 'tournee', gauche: ['minuteurs', 'hangars', 'mission'], droite: ['solde', 'gains'], hautColonnes: true },
];

/** Tous les panneaux d'un écran, dans l'ordre de lecture. */
export function panneauxDe(e: Ecran): string[] {
  return [...(e.haut ? [e.haut] : []), ...(e.centre ? [e.centre] : []), ...(e.gauche ?? []), ...(e.droite ?? []), ...(e.bas ?? [])];
}
