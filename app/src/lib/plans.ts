// Mots français et petites mises en forme de l'écran « Plans et récompenses ». Rien ici ne vient
// du jeu : les noms et les valeurs sont dans donnees/patchs/<version>/missions.json et carte.json.
import type { Atlas, ModeRessource, Objet } from '@copilote/carte';
import { categorieDe, nomDe, type Acces, type Bonus, type Categorie, type Contrat, type Exigence, type Matiere, type Origine, type PaquetMissions, type Plan } from '@copilote/missions';
import type { Ton } from '@copilote/ui';

export const CATEGORIES: Record<Categorie, string> = {
  arme: 'Armes à pied', armure: 'Armures', munition: 'Munitions', accessoire: 'Accessoires et outils',
  composant: 'Composants de vaisseau', arme_vaisseau: 'Armes de vaisseau', outil_vaisseau: 'Outils de vaisseau', autre: 'Divers',
};

const PIECES: Record<string, string> = {
  Char_Armor_Helmet: 'Casque', Char_Armor_Torso: 'Plastron', Char_Armor_Arms: 'Bras', Char_Armor_Legs: 'Jambes',
  Char_Armor_Backpack: 'Sac à dos', Char_Armor_Undersuit: 'Combinaison', PowerPlant: 'Générateur', Cooler: 'Refroidisseur',
  Shield: 'Bouclier', Radar: 'Radar', QuantumDrive: 'Moteur quantique', WeaponMining: 'Laser de minage', TractorBeam: 'Rayon tracteur',
  SalvageHead: 'Tête de récupération', SalvageModifier: 'Module de récupération', MiningModifier: 'Module de minage',
};
const POIDS: Record<string, string> = { Light: 'légère', Medium: 'intermédiaire', Heavy: 'lourde' };
const ARMES: Record<string, string> = {
  rifle: 'Fusil', pistol: 'Pistolet', sniper: 'Fusil de précision', smg: 'Mitraillette', lmg: 'Mitrailleuse', shotgun: 'Fusil à pompe',
  launcher: 'Lanceur', melee: 'Arme blanche', cannon: 'Canon', repeater: 'Répéteur', gatling: 'Gatling', scatter: 'Canon à dispersion', massdriver: 'Canon électromagnétique',
  optics: 'Viseur', barrel: 'Embout de canon', underbarrel: 'Accessoire sous canon',
};

/** « Casque, armure lourde », « Bouclier, taille 2 »… : ce qu'est l'objet, en peu de mots. */
export function genreDe(p: Plan): string {
  const c = categorieDe(p);
  const piece = PIECES[p.type ?? ''] ?? ARMES[p.famille.split('/').find((m) => ARMES[m]) ?? ''];
  const de = c === 'armure' ? (POIDS[p.sous_type ?? ''] ? `armure ${POIDS[p.sous_type!]}` : null) : ['composant', 'arme_vaisseau', 'outil_vaisseau'].includes(c) && p.taille ? `taille ${p.taille}` : null;
  return [piece ?? (c === 'munition' ? 'Chargeur' : CATEGORIES[c]), de].filter(Boolean).join(', ');
}

const PROPRIETES: Record<string, string> = {
  gpp_armor_damagemitigation: 'Dégâts absorbés', gpp_armor_temperaturemin: 'Température minimale', gpp_armor_temperaturemax: 'Température maximale',
  gpp_armor_radiationdissipation: 'Dissipation des radiations', gpp_weapon_tractor_fullstrengthdist: 'Distance à pleine force',
  gpp_weapon_tractor_maxdist: 'Distance maximale', gpp_weapon_tractor_maxvolume: 'Volume maximal', gpp_weapon_damage: "Force d'impact",
  gpp_weapon_recoil_smoothness: 'Recul, à-coups', gpp_weapon_recoil_handling: 'Recul, tenue', gpp_weapon_recoil_kick: 'Recul, poussée',
  gpp_weapon_firerate: 'Cadence de tir', gpp_health_maxhealth: 'Solidité', gpp_itemresource_coolantgeneration: 'Refroidissement',
  gpp_itemresource_powergeneration: 'Énergie produite', gpp_quantum_speed: 'Vitesse quantique', gpp_quantum_fuelrequirement: 'Consommation quantique',
  gpp_radar_minaimassistdistance: 'Aide à la visée, distance min.', gpp_radar_maxaimassistdistance: 'Aide à la visée, distance max.',
  gpp_weapon_hullscraping_efficiency: 'Rendement', gpp_weapon_hullscraping_radius: 'Rayon', gpp_weapon_hullscraping_speed: 'Vitesse', gpp_shield_maxhealth: 'Force du bouclier',
};
export const proprieteDe = (p: PaquetMissions, id: string): string => PROPRIETES[id] ?? (p.proprietes[id] ? nomDe(p.proprietes[id]) : id);

const nombre = (n: number, d = 2) => n.toLocaleString('fr-FR', { maximumFractionDigits: d });
/** « +12 % » pour un facteur, « +3 » pour un ajout. */
export function bonusLisible(b: Bonus): string {
  const v = b.mode === 'x' ? Math.round((b.valeur - 1) * 1000) / 10 : Math.round(b.valeur * 100) / 100;
  return `${v > 0 ? '+' : v < 0 ? '−' : ''}${nombre(Math.abs(v))}${b.mode === 'x' ? ' %' : ''}`;
}
export const quantiteDe = (m: Pick<Matiere, 'scu' | 'quantite'>): string => (m.scu !== undefined ? `${nombre(m.scu, 3)} SCU` : `× ${nombre(m.quantite ?? 1)}`);

/** Une chance de 0 à 1 ; les très petites ne s'arrondissent pas à zéro. */
export function chanceLisible(c: number): string {
  const p = c * 100;
  if (p > 0 && p < 1) return '< 1 %';
  return `${Math.round(p)} %`;
}
export function dureeLisible(s: number): string {
  if (s < 60) return `${s} s`;
  const [h, m, r] = [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60];
  return [h && `${h} h`, m && `${m} min`, r && !h && `${r} s`].filter(Boolean).join(' ');
}

export const ACCES: Record<Acces, { mot: string; ton: Ton }> = {
  ouvert: { mot: 'Ouvert', ton: 'ok' }, a_regler: { mot: 'Rang à régler', ton: 'neutre' },
  trop_bas: { mot: 'Rang trop bas', ton: 'attention' }, depasse: { mot: 'Rang dépassé', ton: 'attention' },
};

const SYSTEMES: Record<string, string> = { stanton: 'Stanton', pyro: 'Pyro', nyx: 'Nyx' };
export const titreDe = (c: Contrat): string => (c.sans_titre ? 'Contrat sans nom dans les fichiers du jeu' : c.titre_fr ?? c.titre);
export const lieuxContrat = (c: Contrat): string => (c.systemes?.length ? c.systemes.map((s) => SYSTEMES[s] ?? s) : (c.astres ?? []).slice(0, 3)).join(', ');

/** Conditions de rang d'un contrat, une par réputation : le jeu en écrit parfois plusieurs, toutes exigées,
 *  on garde donc le minimum le plus haut et le maximum le plus bas. */
export function exigences(p: PaquetMissions, c: Contrat): Exigence[] {
  const vues = new Map<string, Exigence>();
  for (const [f, e, min, max] of c.rang ?? []) {
    const seuil = (id: string | null) => p.echelles[e]?.rangs.find((r) => r.id === id)?.seuil;
    const avant = vues.get(`${f}|${e}`);
    if (!avant) { vues.set(`${f}|${e}`, [f, e, min, max]); continue; }
    if ((seuil(min) ?? -Infinity) > (seuil(avant[2]) ?? -Infinity)) avant[2] = min;
    if ((seuil(max) ?? Infinity) < (seuil(avant[3]) ?? Infinity)) avant[3] = max;
  }
  return [...vues.values()];
}
export function exigenceLisible(p: PaquetMissions, [faction, echelle, min, max]: Exigence): string {
  const rangs = p.echelles[echelle]?.rangs ?? [];
  const nom = (id: string | null) => rangs.find((r) => r.id === id);
  const [bas, haut] = [nom(min), nom(max)];
  const f = p.factions[faction] ? nomDe(p.factions[faction]) : faction;
  // Le rang le plus haut n'est pas une limite : inutile de l'écrire.
  const limite = haut && haut !== rangs.at(-1) ? haut : null;
  if (bas && limite) return bas === limite ? `${f} : ${nomDe(bas)} seulement` : `${f} : de ${nomDe(bas)} à ${nomDe(limite)}`;
  if (bas) return `${f} : ${nomDe(bas)} ou plus`;
  return limite ? `${f} : jusqu'à ${nomDe(limite)}` : f;
}

/** Les réputations qui ouvrent des contrats à récompense, des plus utiles aux moins utiles. */
export function reputationsUtiles(p: PaquetMissions): { faction: string; echelle: string; contrats: number }[] {
  const n = new Map<string, { faction: string; echelle: string; contrats: number }>();
  for (const c of [...p.contrats, ...p.wikelo])
    for (const cle of new Set(exigences(p, c).map(([f, e]) => `${f}|${e}`))) {
      const [faction, echelle] = cle.split('|');
      const x = n.get(cle) ?? { faction, echelle, contrats: 0 };
      x.contrats++;
      n.set(cle, x);
    }
  return [...n.values()].sort((a, b) => b.contrats - a.contrats);
}

const ECHELLES: Record<string, string> = { reputationscope_shipcombat_headhunters: 'Combat spatial' };
export const echelleDe = (p: PaquetMissions, id: string): string => ECHELLES[id] ?? (p.echelles[id] ? nomDe(p.echelles[id]) : '');

export interface LigneOrigine { cle: string; o: Origine & { acces: Acces }; conditions: string[]; lieux: string; variantes: number }
/** Les contrats à afficher : ceux que rien ne distingue à l'écran ne font qu'une ligne. */
export function lignesOrigines(p: PaquetMissions, liste: (Origine & { acces: Acces })[]): LigneOrigine[] {
  const r = new Map<string, LigneOrigine>();
  for (const o of liste) {
    const conditions = exigences(p, o.contrat).map((e) => exigenceLisible(p, e));
    const lieux = lieuxContrat(o.contrat);
    const { titre, evenement, suite, a_confirmer } = o.contrat;
    const cle = [titre, chanceLisible(o.chance), o.parmi, conditions, lieux, evenement, suite, a_confirmer].join('|');
    const l = r.get(cle);
    if (l) l.variantes++;
    else r.set(cle, { cle, o, conditions, lieux, variantes: 1 });
  }
  return [...r.values()];
}

/* ---------- Où trouver une matière ---------- */

/** La carte écrit « Savrillium » et « Janalite (Caves only) » ; les recettes « Savrilium » et « Janalite ». */
const cleMatiere = (n: string) => n.replace(/ \((Caves( only)?|Ore)\)$/, '').replace('Savrillium', 'Savrilium').toLowerCase();

export interface Gisement { astre: Objet; mode: ModeRessource }
export function indexGisements(atlas: Atlas): (nom: string) => Gisement[] {
  const index = new Map<string, Gisement[]>();
  for (const astre of atlas.objets.values())
    for (const [mode, liste] of Object.entries(astre.ressources ?? {}) as [ModeRessource, string[]][])
      for (const r of liste) {
        const l = index.get(cleMatiere(r)) ?? [];
        if (!l.some((g) => g.astre === astre && g.mode === mode)) l.push({ astre, mode });
        index.set(cleMatiere(r), l);
      }
  return (nom) => index.get(cleMatiere(nom)) ?? [];
}
const VERBES: Record<ModeRessource, string> = { vaisseau: 'En vaisseau', main: 'À la main', cueillette: 'À cueillir' };
/** « En vaisseau : Daymar, Aberdeen et 3 autres » ; null si la carte ne connaît pas la matière. */
export function ouTrouver(g: Gisement[], max = 3): string | null {
  if (!g.length) return null;
  const modes = [...new Set(g.map((x) => x.mode))];
  return modes
    .map((m) => {
      const noms = [...new Set(g.filter((x) => x.mode === m).map((x) => x.astre.nom))];
      const reste = noms.length - max;
      return `${VERBES[m]} : ${noms.slice(0, max).join(', ')}${reste > 0 ? ` et ${reste} autre${reste > 1 ? 's' : ''}` : ''}`;
    })
    .join('. ');
}
