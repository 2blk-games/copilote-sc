// Les écrans du tableau de bord et leurs panneaux. Un panneau est une vue indépendante : il peut
// être masqué sur un écran ou détaché dans sa propre fenêtre (toutes lisent le même état).
import type { Component } from 'svelte';
import PanneauLieu from '../panneaux/PanneauLieu.svelte';
import PanneauMission from '../panneaux/PanneauMission.svelte';
import PanneauQuantum from '../panneaux/PanneauQuantum.svelte';
import PanneauSolde from '../panneaux/PanneauSolde.svelte';
import PanneauVaisseau from '../panneaux/PanneauVaisseau.svelte';
import PanneauArmes from '../panneaux/PanneauArmes.svelte';
import PanneauVol from '../panneaux/PanneauVol.svelte';
import PanneauPied from '../panneaux/PanneauPied.svelte';
import PanneauAlarmes from '../panneaux/PanneauAlarmes.svelte';
import PanneauActions from '../panneaux/PanneauActions.svelte';
import PanneauMinage from '../panneaux/PanneauMinage.svelte';
import PanneauCommerce from '../panneaux/PanneauCommerce.svelte';
import PanneauHologramme from '../panneaux/PanneauHologramme.svelte';
import PanneauCarte from '../panneaux/PanneauCarte.svelte';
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
  quantum: { id: 'quantum', nom: 'Quantum', composant: PanneauQuantum },
  solde: { id: 'solde', nom: 'Solde', composant: PanneauSolde },
  vaisseau: { id: 'vaisseau', nom: 'Vaisseau', composant: PanneauVaisseau },
  systemes: { id: 'systemes', nom: 'Systèmes', composant: PanneauVaisseau, props: { court: true } },
  armes: { id: 'armes', nom: 'Armes et leurres', composant: PanneauArmes },
  vol: { id: 'vol', nom: 'Instruments de vol', composant: PanneauVol },
  pied: { id: 'pied', nom: 'Vitaux', composant: PanneauPied },
  alarmes: { id: 'alarmes', nom: 'Alarmes', composant: PanneauAlarmes },
  actions: { id: 'actions', nom: 'Actions', composant: PanneauActions },
  minage: { id: 'minage', nom: 'Casse de roche', composant: PanneauMinage },
  hologramme: { id: 'hologramme', nom: 'Hologramme', composant: PanneauHologramme },
  carte: { id: 'carte', nom: 'Carte', composant: PanneauCarte },
  commerce: { id: 'commerce', nom: 'Cargaison', composant: PanneauCommerce },
};

/** Un écran : un cadran au centre, des plaques à gauche et à droite, des bandes en bas.
 *  Sans cadran, les panneaux de `bas` prennent toute la largeur. */
export interface Ecran {
  id: string;
  nom: string;
  /** Le panneau rond posé au centre. */
  centre?: string;
  gauche?: string[];
  droite?: string[];
  bas?: string[];
}

export const ECRANS: Ecran[] = [
  { id: 'general', nom: 'Général', centre: 'situation', gauche: ['mission', 'quantum'], droite: ['solde', 'vaisseau'] },
  { id: 'vol', nom: 'Vol', centre: 'hologramme', gauche: ['vol', 'quantum'], droite: ['systemes', 'armes', 'mission'], bas: ['alarmes'] },
  { id: 'pied', nom: 'À pied', centre: 'pied', bas: ['mission', 'lieu', 'solde'] },
  { id: 'minage', nom: 'Minage', bas: ['minage'], gauche: ['vaisseau'], droite: ['lieu'] },
  { id: 'trading', nom: 'Trading', centre: 'commerce', gauche: ['quantum', 'lieu'], droite: ['solde', 'mission'] },
  { id: 'carte', nom: 'Carte', bas: ['carte'] },
  { id: 'actions', nom: 'Actions', bas: ['actions'] },
];

/** Tous les panneaux d'un écran, dans l'ordre de lecture. */
export function panneauxDe(e: Ecran): string[] {
  return [...(e.centre ? [e.centre] : []), ...(e.gauche ?? []), ...(e.droite ?? []), ...(e.bas ?? [])];
}
