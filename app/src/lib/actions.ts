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

/** Une même fonction du jeu et ses variantes (activer, désactiver, ON/OFF…), à montrer ensemble. */
export interface GroupeActions {
  /** Ce que les libellés ont en commun, écrit une seule fois : « S.C.V.I. : stabilité ». */
  base: string;
  /** Chaque action avec le reste de son libellé : « Activer », « Désactiver », « ON/OFF ». */
  variantes: { action: ActionMenu; mot: string }[];
}

const majuscule = (s: string) => s.charAt(0).toLocaleUpperCase('fr') + s.slice(1);
/**
 * Les façons de couper un libellé du jeu en « fonction » + « variante ». On ne devine rien : les deux
 * morceaux sont les mots du jeu, coupés là où il met lui-même un « : », une parenthèse, un ON/OFF ou
 * un numéro final.
 */
function coupes(libelle: string): { base: string; mot: string }[] {
  const r: { base: string; mot: string }[] = [];
  const deuxPoints = libelle.lastIndexOf(' : ');
  if (deuxPoints > 0) r.push({ base: libelle.slice(0, deuxPoints), mot: libelle.slice(deuxPoints + 3) });
  const m = /^(.*\S)\s*\(([^()]+)\)\.?$/.exec(libelle) ?? /^(.*\S)\s+(ON\/OFF|ON|OFF)$/.exec(libelle) ?? /^(.*\D)\s+(\d+)$/.exec(libelle);
  if (m) r.push({ base: m[1], mot: m[2] });
  // « Sécurité anti-G ON/OFF (alterner/maintenir) » : le ON/OFF fait partie de la variante.
  const fin = /^(.*\S)\s+((?:ON\/OFF|ON|OFF)\s*\(.*\))$/.exec(libelle);
  if (fin) r.push({ base: fin[1], mot: fin[2] });
  return r.map((c) => ({ base: c.base.replace(/\s*:$/, '').trim(), mot: majuscule(c.mot.trim()) })).filter((c) => c.base.length > 1 && c.mot);
}

/**
 * Réunit les actions d'une même fonction : trois touches « … : activer », « … : désactiver » et
 * « … (ON/OFF) » deviennent un bloc au nom écrit une fois, avec trois petites touches. Une action
 * seule reste telle quelle. L'ordre du jeu est gardé : un groupe prend la place de sa première action.
 */
export function grouperActions(actions: ActionMenu[]): (ActionMenu | GroupeActions)[] {
  const candidates = actions.map((a) => coupes(a.libelle));
  const partage = new Map<string, number>();
  for (const c of candidates) for (const base of new Set(c.map((x) => x.base))) partage.set(base, (partage.get(base) ?? 0) + 1);
  // La coupe retenue : la base la plus longue (la plus précise) que d'autres actions peuvent partager.
  // Si personne d'autre ne la retient finalement, on l'écarte et on essaie la suivante.
  const ecartees = new Set<string>();
  let choix: ({ base: string; mot: string } | undefined)[] = [];
  for (let tour = 0; tour < 4; tour++) {
    choix = candidates.map((c, i) => c.filter((x) => (partage.get(x.base) ?? 0) > 1 && !ecartees.has(`${i}/${x.base}`)).sort((x, y) => y.base.length - x.base.length)[0]);
    const tailles = new Map<string, number>();
    for (const c of choix) if (c) tailles.set(c.base, (tailles.get(c.base) ?? 0) + 1);
    const seules = choix.flatMap((c, i) => (c && tailles.get(c.base) === 1 ? [`${i}/${c.base}`] : []));
    if (!seules.length) break;
    for (const s of seules) ecartees.add(s);
  }
  const tailles = new Map<string, number>();
  for (const c of choix) if (c) tailles.set(c.base, (tailles.get(c.base) ?? 0) + 1);
  const groupes = new Map<string, GroupeActions>();
  const sortie: (ActionMenu | GroupeActions)[] = [];
  actions.forEach((action, i) => {
    const c = choix[i];
    if (!c || (tailles.get(c.base) ?? 0) < 2) return void sortie.push(action);
    let g = groupes.get(c.base);
    if (!g) { g = { base: c.base, variantes: [] }; groupes.set(c.base, g); sortie.push(g); }
    g.variantes.push({ action, mot: c.mot });
  });
  return sortie;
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
