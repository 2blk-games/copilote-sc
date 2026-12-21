// Les écrans du tableau de bord et leurs panneaux. Un panneau est une vue indépendante : il peut
// être masqué sur un écran ou détaché dans sa propre fenêtre (toutes lisent le même état).
import type { Component } from 'svelte';
import PanneauLieu from '../panneaux/PanneauLieu.svelte';
import PanneauMission from '../panneaux/PanneauMission.svelte';
import PanneauQuantum from '../panneaux/PanneauQuantum.svelte';
import PanneauSolde from '../panneaux/PanneauSolde.svelte';
import PanneauVaisseau from '../panneaux/PanneauVaisseau.svelte';
import PanneauVol from '../panneaux/PanneauVol.svelte';
import PanneauPied from '../panneaux/PanneauPied.svelte';
import PanneauAlarmes from '../panneaux/PanneauAlarmes.svelte';
import PanneauActions from '../panneaux/PanneauActions.svelte';
import PanneauMinage from '../panneaux/PanneauMinage.svelte';
import PanneauCommerce from '../panneaux/PanneauCommerce.svelte';
import PanneauHologramme from '../panneaux/PanneauHologramme.svelte';
import PanneauCarte from '../panneaux/PanneauCarte.svelte';

export interface Panneau {
  id: string;
  nom: string;
  composant: Component;
  /** Prend toute la largeur de la grille. */
  large?: boolean;
}

export const PANNEAUX: Record<string, Panneau> = {
  lieu: { id: 'lieu', nom: 'Lieu', composant: PanneauLieu },
  mission: { id: 'mission', nom: 'Mission suivie', composant: PanneauMission },
  quantum: { id: 'quantum', nom: 'Quantum', composant: PanneauQuantum },
  solde: { id: 'solde', nom: 'Solde', composant: PanneauSolde },
  vaisseau: { id: 'vaisseau', nom: 'Vaisseau', composant: PanneauVaisseau },
  vol: { id: 'vol', nom: 'Instruments de vol', composant: PanneauVol },
  pied: { id: 'pied', nom: 'Vitaux', composant: PanneauPied },
  alarmes: { id: 'alarmes', nom: 'Alarmes', composant: PanneauAlarmes, large: true },
  actions: { id: 'actions', nom: 'Actions', composant: PanneauActions, large: true },
  minage: { id: 'minage', nom: 'Casse de roche', composant: PanneauMinage, large: true },
  hologramme: { id: 'hologramme', nom: 'Hologramme', composant: PanneauHologramme, large: true },
  carte: { id: 'carte', nom: 'Carte', composant: PanneauCarte, large: true },
  commerce: { id: 'commerce', nom: 'Cargaison', composant: PanneauCommerce },
};

export interface Ecran {
  id: string;
  nom: string;
  panneaux: string[];
}

export const ECRANS: Ecran[] = [
  { id: 'general', nom: 'Général', panneaux: ['lieu', 'mission', 'quantum', 'solde'] },
  { id: 'vol', nom: 'Vol', panneaux: ['vol', 'hologramme', 'vaisseau', 'quantum', 'alarmes'] },
  { id: 'pied', nom: 'À pied', panneaux: ['pied', 'lieu', 'mission', 'solde'] },
  { id: 'minage', nom: 'Minage', panneaux: ['minage', 'vaisseau', 'lieu'] },
  { id: 'trading', nom: 'Trading', panneaux: ['commerce', 'quantum', 'solde', 'lieu'] },
  { id: 'carte', nom: 'Carte', panneaux: ['carte'] },
  { id: 'actions', nom: 'Actions', panneaux: ['actions'] },
];
