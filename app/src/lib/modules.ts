// Le menu, rangé par usage : ce qui suit la partie, les métiers, le vaisseau, le savoir.
export interface Module { id: string; groupe: string; nom: string; icone: string }
export const MODULES: Module[] = [
  { id: 'lancement', groupe: 'En jeu', nom: 'Lancement', icone: 'M12 3c4 3 5.5 7 5 12l-2.5 2h-5L7 15c-.5-5 1-9 5-12zM12 9v3M7 15l-3 4M17 15l3 4M12 19v2' },
  { id: 'tableau', groupe: 'En jeu', nom: 'Tableau de bord', icone: 'M3 3h8v8H3zM13 3h8v5h-8zM13 10h8v11h-8zM3 13h8v8H3z' },
  { id: 'missions', groupe: 'En jeu', nom: 'Missions', icone: 'M9 4h6v3H9zM9 5.5H5V21h14V5.5h-4M8.5 12l1.5 1.5 2.5-3M8.5 17h7M14.5 12h1.5' },
  { id: 'session', groupe: 'En jeu', nom: 'Session', icone: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3.5 2' },
  { id: 'trading', groupe: 'Métiers', nom: 'Trading', icone: 'M4 17l5-5 4 4 7-8M15 8h5v5' },
  { id: 'minage', groupe: 'Métiers', nom: 'Minage', icone: 'M4 20l7-7M13 11l3-3M14 4l6 6-4 4-6-6zM3 21h6' },
  { id: 'plans', groupe: 'Métiers', nom: 'Plans', icone: 'M5 3h10l4 4v14H5zM15 3v4h4M8 17v-5h8v5zM12 12V9' },
  { id: 'hangar', groupe: 'Vaisseau', nom: 'Hangar', icone: 'M3 20V10l9-6 9 6v10M7 20v-7h10v7M9.5 16.5h5' },
  { id: 'commandes', groupe: 'Vaisseau', nom: 'Commandes', icone: 'M7 3v8M17 3v8M4 11h6v4H4zM14 11h6v4h-6zM7 15v6M17 15v6' },
  { id: 'carte', groupe: 'Savoir', nom: 'Carte', icone: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM3 12a9 4.5 0 1 0 18 0 9 4.5 0 1 0-18 0M19 8.5a1 1 0 1 0 .1 0' },
  { id: 'encyclopedie', groupe: 'Savoir', nom: 'Encyclopédie', icone: 'M4 4h6a2 2 0 0 1 2 2v14a2 2 0 0 0-2-2H4zM20 4h-6a2 2 0 0 0-2 2v14a2 2 0 0 1 2-2h6zM15 9h2' },
  { id: 'graphismes', groupe: '', nom: 'Graphismes', icone: 'M3 5h18v11H3zM9 20h6M12 16v4M6.5 13l3.5-4 2.5 2.5L15 8.5l2.5 4.5' },
  { id: 'parametres', groupe: '', nom: 'Paramètres', icone: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v3M12 19v3M2 12h3M19 12h3' },
];

/** Toujours au menu : l'écran d'ouverture, et celui où tout se règle. */
const FIXES = ['tableau', 'parametres'];
export const RETIRABLES = MODULES.filter((m) => !FIXES.includes(m.id));
/** Le menu de ce joueur. Un écran retiré du menu reste ouvert à la recherche et aux liens : rien ne mène à un cul-de-sac. */
export const auMenu = (disponible: (id: string) => boolean, horsMenu: string[]) =>
  MODULES.filter((m) => disponible(m.id) && (FIXES.includes(m.id) || !horsMenu.includes(m.id)));
