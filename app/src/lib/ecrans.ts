// Les écrans du tableau de bord et leurs panneaux. Un panneau est une vue indépendante : il peut
// être masqué sur un écran ou détaché dans sa propre fenêtre (toutes lisent le même état).
import type { Component } from 'svelte';
import type { Contexte } from '@copilote/domaine';
import PanneauLieu from '../panneaux/PanneauLieu.svelte';
import PanneauMission from '../panneaux/PanneauMission.svelte';
import PanneauQuantum from '../panneaux/PanneauQuantum.svelte';
import PanneauSolde from '../panneaux/PanneauSolde.svelte';
import PanneauVaisseau from '../panneaux/PanneauVaisseau.svelte';
import PanneauVol from '../panneaux/PanneauVol.svelte';
import PanneauPied from '../panneaux/PanneauPied.svelte';
import PanneauAlarmes from '../panneaux/PanneauAlarmes.svelte';
import PanneauActions from '../panneaux/PanneauActions.svelte';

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
};

export interface Ecran {
  id: string;
  nom: string;
  panneaux: string[];
}

export const ECRANS: Ecran[] = [
  { id: 'general', nom: 'Général', panneaux: ['lieu', 'mission', 'quantum', 'solde'] },
  { id: 'vol', nom: 'Vol', panneaux: ['vol', 'vaisseau', 'quantum', 'alarmes'] },
  { id: 'pied', nom: 'À pied', panneaux: ['pied', 'lieu', 'mission', 'solde'] },
  { id: 'actions', nom: 'Actions', panneaux: ['actions'] },
];

/** L'écran qui convient à la situation, ou null pour ne rien changer. */
export function ecranPourContexte(contexte: Contexte | null): string | null {
  switch (contexte) {
    case 'pied':
    case 'eva':
      return 'pied';
    case 'pilote':
    case 'tourelle':
    case 'equipage':
      return 'vol';
    default:
      return null;
  }
}
