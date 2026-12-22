// Regroupe les cartes d'actions du jeu en quelques situations de jeu, pour n'afficher qu'une
// situation à la fois sur le schéma. C'est un classement d'affichage, pas une donnée du jeu.

export interface Contexte { id: string; nom: string; cartes: string[] }

export const CONTEXTES: Contexte[] = [
  { id: 'vol', nom: 'Vol', cartes: ['spaceship_movement', 'spaceship_general', 'seat_general', 'spaceship_quantum', 'spaceship_docking', 'spaceship_power', 'spaceship_hud', 'spaceship_view', 'spaceship_radar', 'spaceship_scanning', 'spaceship_target_hailing', 'lights_controller', 'vehicle_mfd', 'vehicle_mobiglas', 'stopwatch', 'IFCS_controls'] },
  { id: 'combat', nom: 'Combat', cartes: ['spaceship_weapons', 'spaceship_missiles', 'spaceship_defensive', 'spaceship_targeting', 'spaceship_targeting_advanced', 'spaceship_auto_weapons'] },
  { id: 'minage', nom: 'Minage', cartes: ['spaceship_mining', 'mining'] },
  { id: 'recuperation', nom: 'Récupération', cartes: ['spaceship_salvage', 'tractor_beam'] },
  { id: 'tourelle', nom: 'Tourelle', cartes: ['turret_movement', 'turret_advanced'] },
  { id: 'sol', nom: 'Véhicule au sol', cartes: ['vehicle_general', 'vehicle_driver'] },
  { id: 'pied', nom: 'À pied', cartes: ['player', 'prone', 'incapacitated', 'zero_gravity_eva', 'zero_gravity_traversal', 'player_choice', 'hacking', 'mapui'] },
  { id: 'social', nom: 'Social et caméra', cartes: ['default', 'ui_notification', 'ui_textfield', 'player_emotes', 'player_input_optical_tracking', 'view_director_mode', 'spectator', 'flycam', 'character_customizer'] },
];

const parCarte = new Map(CONTEXTES.flatMap((c) => c.cartes.map((id) => [id, c] as const)));
export const contexteDe = (carte: string): Contexte | null => parCarte.get(carte) ?? null;
