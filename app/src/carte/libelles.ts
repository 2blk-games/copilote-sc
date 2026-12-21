// Les mots français et les icônes de l'écran Carte.
import { norme, type Genre, type ModeRessource, type Objet } from '@copilote/carte';

export const GENRES: Record<Genre, string> = {
  etoile: 'Étoile', planete: 'Planète', lune: 'Lune', ville: 'Ville', station: 'Station', portail: 'Portail de saut',
  lagrange: 'Point de Lagrange', amas: "Amas d'astéroïdes", antenne: 'Relais de communication', base_asteroide: 'Base sur astéroïde',
  avant_poste: 'Avant-poste', centre: 'Centre de distribution', bunker: 'Bunker', securite: 'Poste de sécurité', abri: "Abri d'urgence",
  planque: 'Planque', depot: 'Dépôt', village: 'Village', colonie: 'Colonie', installation: 'Installation', course: 'Circuit de course',
  region: 'Région', groupe: 'Site de Nyx I', hub: 'Hub',
};

/** Les genres qu'on peut montrer ou masquer. */
export const FILTRES: [Genre, string][] = [
  ['ville', 'Villes'], ['station', 'Stations'], ['portail', 'Portails'], ['avant_poste', 'Avant-postes'], ['centre', 'Centres'],
  ['installation', 'Installations'], ['colonie', 'Colonies'], ['village', 'Villages'], ['bunker', 'Bunkers'], ['abri', 'Abris'],
  ['securite', 'Sécurité'], ['planque', 'Planques'], ['depot', 'Dépôts'], ['course', 'Circuits'], ['region', 'Régions'],
  ['groupe', 'Sites de Nyx I'], ['hub', 'Hubs'], ['amas', "Amas d'astéroïdes"], ['base_asteroide', 'Bases sur astéroïde'],
  ['lagrange', 'Lagrange'], ['antenne', 'Relais'],
];

export const ICONES = {
  hangar: 'M2 14V6l6-4 6 4v8M5 14V9h6v5',
  soin: 'M8 3v10M3 8h10',
  raffinerie: 'M3 14V7l3 2V7l3 2V3h3v11zM1.5 14h13',
  cargo: 'M2 5l6-3 6 3v6l-6 3-6-3zM2 5l6 3 6-3M8 8v6',
  vaisseau: 'M8 1.5l2 6 4 4-4-.5L8 14l-2-3-4 .5 4-4z',
  arme: 'M2 6h11v3H8l-1 4H4l1-4H2z',
  repas: 'M4 2v5a2 2 0 004 0V2M6 7v7M12 2c-2 2-2 5 0 6v6',
  amarrage: 'M8 2v7M5 6l3 3 3-3M2 9v4h12V9',
  habit: 'M5 2L1.5 5 3 7.5l2-1V14h6V6.5l2 1L14.5 5 11 2c-1 2-5 2-6 0z',
  emploi: 'M3 2h10v12H3zM5.5 5h5M5.5 8h5M5.5 11h3',
  entretien: 'M10.5 2a3.5 3.5 0 00-3.3 4.7L2 12l2 2 5.3-5.2A3.5 3.5 0 0014 5.5l-2.2 1-1.8-1.8z',
  piece: 'M8 5.5a2.5 2.5 0 100 5 2.5 2.5 0 000-5M8 1.5v2M8 12.5v2M1.5 8h2M12.5 8h2M3.4 3.4l1.4 1.4M11.2 11.2l1.4 1.4M3.4 12.6l1.4-1.4M11.2 4.8l1.4-1.4',
  rover: 'M2 10V7l3-3h5l4 3v3zM4.5 10a1.7 1.7 0 100 3.4 1.7 1.7 0 000-3.4M11.5 10a1.7 1.7 0 100 3.4 1.7 1.7 0 000-3.4',
};
export type Icone = keyof typeof ICONES;

export const ICONE_BESOIN: Record<string, Icone> = {
  entretien: 'entretien', soins: 'soin', raffinerie: 'raffinerie', commerce: 'cargo', armes: 'arme', pieces: 'piece', achat: 'vaisseau', repas: 'repas',
};

const SERVICES: Record<string, [string, Icone]> = {
  Docking: ['Amarrage', 'amarrage'], Garage: ['Garage', 'rover'], Hospital: ['Hôpital', 'soin'], Clinic: ['Clinique', 'soin'],
  Refinery: ['Raffinerie', 'raffinerie'], 'Buy Weapons': ['Armes', 'arme'], 'Buy Ship Items and Weapons': ['Équipement de vaisseau', 'piece'],
  'Buy Armor': ['Armures', 'habit'], 'Buy Clothing': ['Vêtements', 'habit'], 'Buy Vehicles': ['Achat de vaisseaux', 'vaisseau'],
  'Rent Vehicles': ['Location de vaisseaux', 'vaisseau'], 'Buy and Rent Vehicles': ['Achat et location de vaisseaux', 'vaisseau'],
  'Food Court': ['Restauration', 'repas'], 'Vehicle Services': ['Plein, réparation, munitions', 'entretien'],
  'Commodity Trading - Freight Elevator': ['Commerce, monte-charge', 'cargo'], 'Commodity Trading - Loading Dock': ['Commerce, quai de chargement', 'cargo'],
  'Freight Elevator': ['Monte-charge', 'cargo'], 'Notice Board': ["Tableau d'annonces", 'emploi'],
};

export function service(s: string): { nom: string; icone: Icone } {
  const taille = s.match(/^(Hangar|Landing Pad) (\w+)$/);
  if (taille) return { nom: `${taille[1] === 'Hangar' ? 'Hangar' : "Aire d'atterrissage"} ${taille[2]}`, icone: 'hangar' };
  const [nom, icone] = SERVICES[s] ?? [s, 'emploi' as Icone];
  return { nom, icone };
}

export const MODES: [ModeRessource, string, string][] = [
  ['vaisseau', 'En vaisseau', 'À miner en vaisseau'],
  ['main', 'À pied ou en ROC', 'À miner à pied ou en ROC'],
  ['cueillette', 'À récolter', 'À récolter'],
];

const MINERAIS: Record<string, string> = {
  Iron: 'Fer', Copper: 'Cuivre', Tin: 'Étain', Aluminum: 'Aluminium', Ice: 'Glace', Silicon: 'Silicium', Titanium: 'Titane', Gold: 'Or',
  Beryl: 'Béryl', Tungsten: 'Tungstène', Corundum: 'Corindon',
};
export const ressource = (m: string) => MINERAIS[m] ?? m.replace(/ \(Caves( only)?\)/, ', en grotte');

const entier = new Intl.NumberFormat('fr-FR');
const dixieme = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 });
export const km = (d: number) =>
  d >= 1e6 ? `${dixieme.format(d / 1e6)} M km` : d >= 1e4 ? `${entier.format(Math.round(d / 1e3) * 1e3)} km` : `${entier.format(Math.round(d))} km`;

export const distanceEtoile = (o: Objet) => km(norme(o.pos));

/** Graduation ronde (1, 2 ou 5) qui tient dans 130 px. */
export function graduation(kmParPx: number): { texte: string; px: number } {
  const max = kmParPx * 130, base = 10 ** Math.floor(Math.log10(max));
  const u = [5, 2, 1].map((k) => k * base).find((x) => x <= max)!;
  return { texte: km(u), px: Math.round(u / kmParPx) };
}
