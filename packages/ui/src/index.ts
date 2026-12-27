// Point d'entrée de @copilote/ui. Les styles s'importent à part :
//   import '@copilote/ui/tokens.css'; import '@copilote/ui/base.css';   (second écran)
//   import '@copilote/ui/tokens.css'; import '@copilote/ui/hud.css';    (fenêtre HUD)
export { default as Tuile } from './composants/Tuile.svelte';
export { default as Icone } from './composants/Icone.svelte';
export { ICONES, type NomIcone } from './icones';
export { default as Valeur } from './composants/Valeur.svelte';
export { default as Pastille } from './composants/Pastille.svelte';
export { default as Jauge } from './composants/Jauge.svelte';
export { default as Alerte } from './composants/Alerte.svelte';
export { default as Onglets } from './composants/Onglets.svelte';
export { default as BarreModules } from './composants/BarreModules.svelte';
export { default as EtatConnexion } from './composants/EtatConnexion.svelte';
export { default as Logo } from './composants/Logo.svelte';
export { default as Cadran } from './composants/Cadran.svelte';
export { default as Curseur } from './composants/Curseur.svelte';
export { default as ListeDeroulante } from './composants/ListeDeroulante.svelte';
export { default as TuileLieu } from './tuiles/TuileLieu.svelte';
export { default as TuileMission } from './tuiles/TuileMission.svelte';
export { default as TuileQuantum } from './tuiles/TuileQuantum.svelte';
export { default as TuileSolde } from './tuiles/TuileSolde.svelte';
export { default as Hud } from './hud/Hud.svelte';
export * from './format';
export { fleches } from './fleches';
export type * from './types';
