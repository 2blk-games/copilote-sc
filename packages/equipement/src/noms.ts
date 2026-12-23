// Les noms à l'écran : rôles et emplacements en français (le paquet garde les mots du jeu), recherche sans accent.
import type { Emplacement, Vaisseau } from './types';

/** Rôles du jeu, mot du jeu → français. Les textes du jeu quand il les traduit, les nôtres pour le reste. */
const ROLES: Record<string, string> = {
  'Bomber': 'Bombardier', 'Corvette': 'Corvette', 'Destroyer': 'Destroyer', 'Dropship': 'Navette', 'Expedition': 'Expédition',
  'Frigate': 'Frégate', 'Generalist': 'Polyvalent', 'Gunship': 'Canonnière volante', 'Gun Ship': 'Canonnière volante',
  'Heavy Bomber': 'Bombardier lourd', 'Heavy Dropship': 'Navette lourde', 'Heavy Fighter': 'Chasseur lourd', 'Heavy Freight': 'Transport lourd',
  'Heavy Gunship': 'Canonnière volante lourde', 'Heavy Refueling': 'Ravitaillement lourd', 'Heavy Salvage': 'Recyclage lourd',
  'Interceptor': 'Intercepteur', 'Interdiction': 'Interception', 'Light Carrier': 'Porte-vaisseaux léger', 'Light Fighter': 'Chasseur léger',
  'Light Freight': 'Transport léger', 'Light Mining': 'Exploitation minière légère', 'Light Refueling': 'Ravitaillement léger',
  'Light Salvage': 'Recyclage léger', 'Light Science': 'Scientifique léger', 'Luxury Touring': 'Tourisme de luxe', 'Medical': 'Médical',
  'Medium Data': 'Transport de données moyen', 'Medium Fighter': 'Chasseur moyen', 'Medium Freight': 'Transport moyen',
  'Medium Mining': 'Exploitation minière moyenne', 'Medium Salvage': 'Recyclage moyen', 'Modular': 'Modulaire', 'Passenger': 'Passagers',
  'Pathfinder': 'Éclaireur', 'Racing': 'Courses', 'Recovery': 'Récupération', 'Reporting': 'Reportages', 'Snub Carrier': 'Porte-chasseurs auxiliaires',
  'Snub Fighter': 'Chasseur auxiliaire', 'Starter': 'Débutant', 'Stealth Bomber': 'Bombardier furtif', 'Stealth Fighter': 'Chasseur furtif',
  'Touring': 'Tourisme', 'Transport': 'Transport',
};

/** « Starter / Light Freight » → « Débutant / Transport léger » ; un rôle inconnu reste tel que le jeu l'écrit. */
export const nomRole = (role: string | null | undefined): string | null =>
  role ? role.split('/').map((r) => ROLES[r.trim()] ?? r.trim()).join(' / ') : null;

// Les mots des emplacements du jeu. '' : mot qui n'apprend rien (le poste est écrit dans sa colonne).
const MOTS_PORT: Record<string, string> = {
  hardpoint: '', weapon: '', gun: '', turret: '', class: '', base: '', mount: '', gimbal: '', seat: '', laser: '', pilot: '', side: 'sur le côté',
  left: 'à gauche', right: 'à droite', front: 'à l\'avant', forward: 'à l\'avant', rear: 'à l\'arrière', back: 'à l\'arrière', top: 'en haut', upper: 'en haut',
  bottom: 'en bas', lower: 'en bas', mid: 'au milieu', middle: 'au milieu', center: 'au milieu', centre: 'au milieu', inner: 'côté fuselage', outer: 'côté extérieur',
  nose: 'nez', wing: 'aile', wingtip: 'bout d\'aile', tip: 'bout', tail: 'queue', body: 'fuselage', chin: 'menton', cheek: 'joue', bridge: 'passerelle',
  spine: 'dos', spinal: 'axe central', engine: 'moteur', pylon: 'pylône', interior: 'intérieur', maincannon: 'canon principal', main: 'canon principal', cannon: 'canon', sidecannon: 'canon latéral',
  railgun: 'canon électromagnétique', remote: 'télécommandée', manned: 'habitée', assault: 'd\'assaut', fixed: 'fixe',
};
// Mots que le jeu colle parfois : « turret_backtopright », « weapon_frontleft », « remoteturret ».
const COLLES = /(remote|front|rear|back|top|bottom|center|centre)(?=(turret|top|bottom|left|right|mount))/g;

/** Emplacement lisible : « hardpoint_weapon_wing_bottom_left » → « Aile, en bas, à gauche ». Vide si le jeu ne dit rien de plus que « arme ». */
export function nomPort(port: string): string {
  const mots = port.replace(/([a-z])([A-Z])/g, '$1_$2').toLowerCase()
    .replace(/class_?\d+/g, '').replace(COLLES, '$1_').replace('main_cannon', 'maincannon').split(/[_\s]+/).filter(Boolean);
  // La partie du vaisseau d'abord (« Aile »), puis où elle est, puis le genre de tourelle, puis le numéro.
  const partie: string[] = [], place: string[] = [], genre: string[] = [], numero: string[] = [];
  for (const m of mots) {
    if (/^s\d+$/.test(m)) continue; // la taille a sa colonne
    const mot = /^\d+$/.test(m) ? `n° ${Number(m)}` : MOTS_PORT[m] ?? m;
    const ou = /^\d/.test(m) ? numero : /^(remote|manned|assault|fixed)$/.test(m) ? genre : /^(à|en|au|sur|côté) /.test(mot) ? place : partie;
    if (mot && !ou.includes(mot)) ou.push(mot);
  }
  const texte = [...partie, ...place, ...genre, ...numero].join(', ');
  return texte.charAt(0).toUpperCase() + texte.slice(1);
}

/** Le nom de chaque emplacement d'un vaisseau, sans doublon : deux canons d'une même tourelle sont numérotés. */
export function nomsEmplacements(v: Vaisseau): string[] {
  const noms = v.armes.map((e: Emplacement) => nomPort(e.port) || (/turret/i.test(e.port) ? 'Tourelle' : 'Canon'));
  const total = new Map<string, number>(), vus = new Map<string, number>();
  for (const n of noms) total.set(n, (total.get(n) ?? 0) + 1);
  return noms.map((n) => {
    if (total.get(n) === 1) return n;
    vus.set(n, (vus.get(n) ?? 0) + 1);
    return `${n} · n° ${vus.get(n)}`;
  });
}

/** Texte comparable : sans accent, sans casse, sans ponctuation (« Attrition‑1 » se trouve avec « attrition-1 »). */
export const simplifier = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** Tous les mots tapés sont-ils dans le texte ? Rien de tapé : oui. */
export function correspond(texte: string, recherche: string): boolean {
  const foin = simplifier(texte);
  return simplifier(recherche).split(' ').every((m) => foin.includes(m));
}
