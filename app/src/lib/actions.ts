// Le menu des actions : donne un nom français et une famille à chaque action que le jeu propose.
// Les noms viennent du paquet de données du patch (commandes.json, textes du jeu), complétés par les
// traductions de l'app (libelles_fr_app.json) là où le jeu n'a pas de français ; les familles sont un rangement propre à l'app, d'après la « carte » d'actions du jeu (spaceship_power, player…).
import type { ActionJeu } from '@copilote/domaine';
import { paquetCommandes, nomCarte, libelleFr, depuisId } from './commandes';

export interface Famille { id: string; nom: string; cartes: string[] }

/** Les familles, dans l'ordre du menu. Une carte inconnue va dans « Autres ». */
export const FAMILLES: Famille[] = [
  { id: 'vol', nom: 'Vol', cartes: ['spaceship_movement', 'spaceship_quantum', 'spaceship_docking', 'spaceship_general', 'IFCS_controls'] },
  { id: 'energie', nom: 'Énergie et lumières', cartes: ['spaceship_power', 'lights_controller'] },
  { id: 'combat', nom: 'Armes et défense', cartes: ['spaceship_weapons', 'spaceship_missiles', 'spaceship_defensive', 'spaceship_auto_weapons', 'turret_movement', 'turret_advanced'] },
  { id: 'ciblage', nom: 'Ciblage et scan', cartes: ['spaceship_targeting', 'spaceship_targeting_advanced', 'spaceship_target_hailing', 'spaceship_radar', 'spaceship_scanning'] },
  { id: 'metiers', nom: 'Minage et recyclage', cartes: ['spaceship_mining', 'spaceship_salvage', 'tractor_beam', 'mining'] },
  { id: 'bord', nom: 'Sièges et écrans', cartes: ['seat_general', 'vehicle_mfd', 'vehicle_mobiglas', 'spaceship_hud', 'stopwatch'] },
  { id: 'pied', nom: 'À pied et EVA', cartes: ['player', 'prone', 'incapacitated', 'zero_gravity_eva', 'zero_gravity_traversal', 'player_choice', 'hacking'] },
  { id: 'sol', nom: 'Véhicule au sol', cartes: ['vehicle_general', 'vehicle_driver'] },
  { id: 'vue', nom: 'Vues et caméra', cartes: ['spaceship_view', 'view_director_mode', 'spectator', 'flycam'] },
  { id: 'social', nom: 'Social et voix', cartes: ['default', 'ui_notification', 'player_emotes', 'player_input_optical_tracking'] },
  { id: 'autres', nom: 'Autres', cartes: [] },
];

const familleDeCarte = new Map(FAMILLES.flatMap((f) => f.cartes.map((c) => [c, f.id] as const)));
const parCarteEtId = new Map(paquetCommandes.actions.map((a) => [`${a.carte}/${a.id}`, a]));
const parId = new Map<string, (typeof paquetCommandes.actions)[number]>();
for (const a of paquetCommandes.actions) if (!parId.has(a.id)) parId.set(a.id, a);

const propre = (s: string) => s.replace(/\\n|\n/g, ' ').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
/** Le nom français d'une action d'après son seul identifiant (journal) : « v_lights » → « Phares ». */
export function nomAction(id: string): string {
  const fiche = parId.get(id);
  return propre((fiche && (libelleFr(fiche) || fiche.nom_en)) || depuisId(id));
}

export interface ActionMenu {
  /** Identifiant envoyé au jeu. */
  nom: string;
  maintien: boolean;
  /** Nom à afficher : français du jeu, sinon traduction de l'app, sinon anglais, sinon identifiant rendu lisible. */
  libelle: string;
  /** Nom anglais du jeu (ou identifiant rendu lisible), pour la recherche et pour distinguer. */
  anglais: string;
  /** Précision affichée quand deux actions portent le même nom français. */
  detail: string | null;
  famille: string;
  /** Sous-titre du groupe : le nom de la carte d'actions dans le jeu. */
  groupe: string;
}

/** Range les actions du jeu par famille puis par groupe, chacune avec son nom lisible. */
export function preparerActions(actions: ActionJeu[]): ActionMenu[] {
  const liste = actions.map((a) => {
    // la catégorie donnée par le jeu est le nom de sa carte d'actions ; sinon on retrouve la carte par l'identifiant
    const fiche = parCarteEtId.get(`${a.categorie}/${a.nom}`) ?? parId.get(a.nom) ?? null;
    const carte = familleDeCarte.has(a.categorie) ? a.categorie : fiche?.carte ?? a.categorie;
    return {
      nom: a.nom,
      maintien: a.maintien,
      libelle: propre((fiche && (libelleFr(fiche) || fiche.nom_en)) || depuisId(a.nom)),
      detail: null as string | null,
      anglais: fiche?.nom_en ? propre(fiche.nom_en) : depuisId(a.nom),
      famille: familleDeCarte.get(carte) ?? 'autres',
      // une carte hors des familles a quand même un nom (dans « Autres »)
      groupe: familleDeCarte.has(carte) || paquetCommandes.cartes.some((x) => x.id === carte) ? nomCarte(carte) : propre(a.categorie),
    };
  });
  // Deux actions au même nom français (le jeu en a) : on ajoute le nom anglais pour les distinguer,
  // ou l'identifiant rendu lisible quand l'anglais est lui aussi en double.
  const compter = (cle: (a: (typeof liste)[number]) => string) => {
    const n = new Map<string, number>();
    for (const a of liste) n.set(cle(a), (n.get(cle(a)) ?? 0) + 1);
    return (a: (typeof liste)[number]) => n.get(cle(a)) ?? 0;
  };
  const memeNom = compter((a) => `${a.famille}/${a.libelle}`);
  const memeAnglais = compter((a) => `${a.famille}/${a.libelle}/${a.anglais}`);
  return liste.map((a) => {
    const detail = memeNom(a) < 2 ? null : memeAnglais(a) < 2 && a.anglais !== a.libelle ? a.anglais : depuisId(a.nom);
    return { ...a, detail };
  });
}

const sansAccent = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Filtre par mots, sans tenir compte des accents ni de la casse. */
export function filtrerActions(actions: ActionMenu[], recherche: string): ActionMenu[] {
  const mots = sansAccent(recherche).split(/\s+/).filter(Boolean);
  if (!mots.length) return actions;
  return actions.filter((a) => {
    const texte = sansAccent(`${a.libelle} ${a.anglais} ${a.detail ?? ''} ${a.groupe} ${a.nom}`);
    return mots.every((m) => texte.includes(m));
  });
}
