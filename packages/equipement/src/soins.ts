// Les stylos médicaux du patch : ce que chacun soigne, le taux de drogue dans le sang (BDL) qu'il ajoute,
// et où l'on en est après plusieurs prises. Les chiffres viennent du paquet `soins.json` ; rien n'est mesuré en jeu.

export interface EffetSoin { type: string; duree_s?: number }
export interface Injecteur {
  id: string; nom: string; nom_fr: string | null; description: string | null; description_fr: string | null;
  substances: string[]; volume_uscu: number; bdl: number; soin: number; faim: number; soif: number;
  repit_radiation_s: number | null; effets: EffetSoin[]; fiche: string;
}
export interface PalierBdl { type: string; de: number; a: number; effets: string[] }
export interface PaquetSoins {
  meta: { version_jeu: string; lu_le: string; source: string; confiance: string; limites: string };
  bdl: { maximum: number; baisse_par_s: number; surdose: number; paliers: PalierBdl[]; fiche: string } | null;
  injecteurs: Injecteur[];
}

/** Les effets des fiches portent un nom de fichier : voici ce qu'ils soulagent, en mots. Un effet absent d'ici n'est pas montré. */
const SOULAGE: Record<string, string> = {
  HurtLocomotionMask: 'Jambe blessée (boiterie)',
  TraversalLockMask: 'Impossible de grimper ou sauter',
  TraversalLockProneMask: 'Impossible de grimper ou sauter',
  ArmsLockMask: 'Bras blessé',
  StunRecoveryMask: 'Commotion, étourdissement',
  MoveSpeedMask: 'Déplacement ralenti',
  WeaponSwayMask: 'Visée qui tremble',
  ADSEnterMask: 'Visée qui tremble',
  StaminaRegenMask: 'Essoufflement',
  StaminaPoolMask: 'Essoufflement',
  WheezingAudioMask: 'Respiration sifflante',
  BloodVisionMask: 'Vue brouillée',
  MuffledAudioInjuryMask: 'Sons étouffés',
  RadiationAntidote: 'Radiations',
  OverdoseRevival: 'Surdose',
  OverdoseRevivalBDLDecay: 'Taux de drogue trop haut',
  Oxygene: "Manque d'oxygène dans la combinaison",
};

export const PALIERS_FR: Record<string, string> = {
  MildlyIntoxicated: 'Légèrement drogué',
  Intoxicated: 'Drogué',
  Overdosed: 'Surdose',
};

/** Ce que le stylo soulage, sans doublon, dans l'ordre de la fiche. */
export function soulage(i: Injecteur): string[] {
  const vus: string[] = [];
  if (i.soin > 0) vus.push('Points de vie, saignement');
  for (const e of i.effets) {
    const mot = SOULAGE[e.type];
    if (mot && !vus.includes(mot)) vus.push(mot);
  }
  if (i.faim > 0 || i.soif > 0) vus.push('Faim et soif');
  return vus;
}

/** Tous les symptômes connus du paquet, triés. */
export function symptomes(paquet: PaquetSoins): string[] {
  return [...new Set(paquet.injecteurs.flatMap(soulage))].sort((a, b) => a.localeCompare(b, 'fr'));
}

/** Les stylos qui soulagent ce symptôme, celui qui charge le moins le sang d'abord. */
export function pourSymptome(paquet: PaquetSoins, symptome: string): Injecteur[] {
  return paquet.injecteurs.filter((i) => soulage(i).includes(symptome)).sort((a, b) => a.bdl - b.bdl || a.nom.localeCompare(b.nom));
}

/** Taux de drogue après ces prises (`{ id: nombre }`), plafonné au maximum du jeu. */
export function bdlApres(paquet: PaquetSoins, prises: Record<string, number>, depart = 0): number {
  const total = paquet.injecteurs.reduce((s, i) => s + i.bdl * Math.max(0, prises[i.id] ?? 0), depart);
  return Math.min(total, paquet.bdl?.maximum ?? total);
}

/** Le palier où tombe ce taux ; null en dessous du premier. */
export function palier(paquet: PaquetSoins, bdl: number): PalierBdl | null {
  return paquet.bdl?.paliers.find((p) => bdl >= p.de && (bdl < p.a || p.a >= (paquet.bdl?.maximum ?? Infinity))) ?? null;
}

/** Secondes pour redescendre à `cible` sans rien prendre ; null si le jeu ne donne pas de baisse. */
export function attente(paquet: PaquetSoins, bdl: number, cible: number): number | null {
  const v = paquet.bdl?.baisse_par_s;
  if (!v || v <= 0) return null;
  return bdl <= cible ? 0 : (bdl - cible) / v;
}

/** Combien de ce stylo on peut encore prendre avant la surdose. */
export function resteAvantSurdose(paquet: PaquetSoins, bdl: number, i: Injecteur): number | null {
  if (!paquet.bdl || i.bdl <= 0) return null;
  // Par prudence, arriver pile au seuil compte déjà comme une surdose.
  return Math.max(0, Math.ceil((paquet.bdl.surdose - bdl) / i.bdl) - 1);
}
