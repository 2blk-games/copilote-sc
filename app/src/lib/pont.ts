// Le lien avec le moteur Rust. Dans l'app du PC, c'est Tauri ; sur le téléphone, c'est le serveur du
// PC (src/telephone/liaison.svelte.ts). Les écrans et les bibliothèques partagés passent par ici, pour
// marcher des deux côtés.
import { invoke as invokeTauri } from '@tauri-apps/api/core';
import { dire, noter } from './boite-noire';
import { listen as listenTauri } from '@tauri-apps/api/event';

export interface Pont {
  invoke<T>(commande: string, args?: Record<string, unknown>): Promise<T>;
  ecouter<T>(evenement: string, recu: (donnees: T) => void): Promise<() => void>;
}

let pont: Pont = {
  invoke: (commande, args) => invokeTauri(commande, args),
  ecouter: (evenement, recu) => listenTauri(evenement, (e) => recu(e.payload as never)),
};

/** À appeler avant tout le reste, au démarrage de la page. */
export function brancherPont(p: Pont) { pont = p; }

/** Un refus du moteur va aussi dans la boîte noire, sans les arguments : ils peuvent porter un relevé du jeu. */
export const invoke = <T>(commande: string, args?: Record<string, unknown>) =>
  pont.invoke<T>(commande, args).catch((e): never => { noter('erreur', `${commande} : ${dire(e)}`); throw e; });
export const ecouter = <T>(evenement: string, recu: (donnees: T) => void) => pont.ecouter<T>(evenement, recu);
