// Ce que le copilote dit de la situation, en une phrase : la ligne d'état du pied d'écran et le
// conseil affiché sous le vaisseau. Fonctions pures, calculées depuis l'état en direct seulement :
// rien n'est inventé quand la télémétrie ne donne pas l'information.
import { oxygeneTombe, reserveAir, resteJauge } from './autonomie';
import type { Alarmes, EtatDirect, Vaisseau, Voyant, Blessure, PartieCorps } from './etat';

export type TonEtat = 'ok' | 'attention' | 'danger' | 'neutre' | 'info';

/** Les faces de bouclier, dans l'ordre du jeu, avec l'adjectif qui va après « bouclier » ou « flanc ». */
export const FACES = [
  { nom: 'Avant', adjectif: 'avant' },
  { nom: 'Arrière', adjectif: 'arrière' },
  { nom: 'Gauche', adjectif: 'gauche' },
  { nom: 'Droite', adjectif: 'droit' },
] as const;

/** Les dix voyants du vaisseau, dans l'ordre du tableau de bord, avec leur nom court et leur nom en phrase. */
export const VOYANTS: { cle: keyof Alarmes; court: string; phrase: string }[] = [
  { cle: 'pwr', court: 'Énergie', phrase: 'énergie' },
  { cle: 'wpn', court: 'Armes', phrase: 'armes' },
  { cle: 'thr', court: 'Propu.', phrase: 'propulseurs' },
  { cle: 'shld', court: 'Boucl.', phrase: 'boucliers' },
  { cle: 'cool', court: 'Froid', phrase: 'refroidissement' },
  { cle: 'qdrv', court: 'Quantum', phrase: 'moteur quantique' },
  { cle: 'radr', court: 'Radar', phrase: 'radar' },
  { cle: 'prox', court: 'Proxi.', phrase: 'proximité' },
  { cle: 'hit', court: 'Impact', phrase: 'impact' },
  { cle: 'misl', court: 'Missile', phrase: 'missile en approche' },
];

/** Seuils d'affichage (choix de l'app, pas des valeurs du jeu) : sous `BAS` c'est rouge, sous `MOYEN` ambre. */
export const SEUIL_BAS = 0.3;
export const SEUIL_MOYEN = 0.6;
export const tonNiveau = (part: number): TonEtat => (part < SEUIL_BAS ? 'danger' : part < SEUIL_MOYEN ? 'attention' : 'ok');

/** La face de bouclier la plus basse. Avec une seule face (bulle), ou quand toutes les faces sont au même
 *  niveau, elle n'a pas de nom de côté : on parle alors des boucliers en entier. */
export function faceFaible(boucliers: Vaisseau['boucliers']): { indice: number; nom: string; adjectif: string | null; part: number } | null {
  const faces = boucliers?.faces ?? [];
  if (!faces.length) return null;
  let indice = 0;
  faces.forEach((f, i) => { if (f < faces[indice]) indice = i; });
  const seule = faces.length === 1;
  const egales = Math.max(...faces) - faces[indice] < 0.02;
  return { indice, nom: seule ? 'Bulle' : FACES[indice]?.nom ?? '', adjectif: seule || egales ? null : FACES[indice]?.adjectif ?? null, part: faces[indice] };
}

/** Vrai quand les boucliers sont à zéro parce qu'ils sont éteints (générateurs ou émetteurs coupés),
 *  et non parce qu'ils ont été vidés : ce n'est pas une alerte tant que le vaisseau est posé. */
export function boucliersCoupes(v: Pick<Vaisseau, 'boucliers' | 'energie'> | null | undefined): boolean {
  if (!v?.boucliers || !v.energie) return false;
  return v.boucliers.niveau < 0.01 && (!v.energie.generateursBoucliers || !v.energie.emetteursBoucliers);
}

const pc = (x: number) => `${Math.round(x * 100)} %`;
const pire = (a: Alarmes, niveau: Voyant) => VOYANTS.find((v) => v.cle !== 'misl' && a[v.cle] === niveau) ?? null;

export interface PhraseEtat {
  ton: TonEtat;
  /** « Alerte », « Attention », « Nominal »… */
  mot: string;
  /** Ce qui ne va pas, ou ce qui va. */
  texte: string;
  /** Vrai pour un danger immédiat (missile) : l'app peut faire battre le point d'état. */
  urgent: boolean;
}

/** Ce que la tenue portée ne supporte pas, calculé ailleurs (packages/equipement) : seuls les mots servent ici. */
export interface AvisTenue { ton: 'attention' | 'danger'; court: string; titre: string; texte: string }

/** La phrase du pied d'écran : le pire d'abord. */
export function phraseEtat(e: Pick<EtatDirect, 'mode' | 'contexte' | 'connexions' | 'alarmes' | 'vaisseau' | 'vol' | 'pied'> & Partial<Pick<EtatDirect, 'blessures' | 'vehiculeSol' | 'autonomie'>>, tenue: AvisTenue | null = null): PhraseEtat {
  const a = e.alarmes;
  if (a?.misl === 'majeur') return { ton: 'danger', mot: 'Alerte', texte: 'missile en approche', urgent: true };
  const majeur = a ? pire(a, 'majeur') : null;
  if (majeur) return { ton: 'danger', mot: 'Alerte', texte: majeur.phrase, urgent: false };
  const coque = e.vaisseau?.coque;
  if (coque != null && coque < SEUIL_BAS) return { ton: 'danger', mot: 'Alerte', texte: `coque à ${pc(coque)}`, urgent: false };
  const coupes = boucliersCoupes(e.vaisseau);
  const enVol = !!e.vol && !e.vol.atterri;
  if (coupes && enVol) return { ton: 'attention', mot: 'Attention', texte: 'boucliers coupés', urgent: false };
  const face = coupes ? null : faceFaible(e.vaisseau?.boucliers ?? null);
  if (face && face.part < SEUIL_BAS) return { ton: 'attention', mot: 'Attention', texte: face.adjectif ? `bouclier ${face.adjectif}` : 'boucliers bas', urgent: false };
  if (a?.misl === 'mineur') return { ton: 'attention', mot: 'Attention', texte: 'missile verrouillé', urgent: false };
  const mineur = a ? pire(a, 'mineur') : null;
  if (mineur) return { ton: 'attention', mot: 'Attention', texte: mineur.phrase, urgent: false };
  if (coque != null && coque < SEUIL_MOYEN) return { ton: 'attention', mot: 'Attention', texte: `coque à ${pc(coque)}`, urgent: false };
  if (e.vol?.hydrogene != null && e.vol.hydrogene < 0.2) return { ton: 'attention', mot: 'Attention', texte: 'hydrogène bas', urgent: false };
  const p = e.pied;
  if (!e.vaisseau && p) {
    const reste = (j: 'oxygene' | 'faim' | 'soif') => { const r = resteJauge(e.autonomie, j); return r ? `, ${r}` : ''; };
    if (p.sante != null && p.sante < SEUIL_BAS) return { ton: 'danger', mot: 'Alerte', texte: `santé à ${pc(p.sante)}`, urgent: false };
    if (p.oxygene != null && p.oxygene < SEUIL_BAS) return { ton: 'danger', mot: 'Alerte', texte: `oxygène à ${pc(p.oxygene)}${reste('oxygene')}`, urgent: false };
    if (oxygeneTombe(e)) return { ton: 'danger', mot: 'Alerte', texte: `oxygène en baisse${reste('oxygene')}`, urgent: false };
    const blessure = [...(e.blessures ?? [])].sort((a, b) => b.gravite - a.gravite)[0];
    if (blessure?.gravite === 3) return { ton: 'danger', mot: 'Alerte', texte: 'blessure grave, va au lit médical', urgent: false };
    if (tenue?.ton !== 'danger' && blessure) return { ton: 'attention', mot: 'Attention', texte: blessure.gravite === 2 ? 'blessure modérée' : 'blessure légère', urgent: false };
    if (tenue) return { ton: tenue.ton, mot: tenue.ton === 'danger' ? 'Alerte' : 'Attention', texte: tenue.court, urgent: false };
    if (reserveAir(e.autonomie)?.bas) return { ton: 'attention', mot: 'Attention', texte: 'réserve d\'air bientôt vide', urgent: false };
    if ((p.faim != null && p.faim < 0.25) || (p.soif != null && p.soif < 0.25)) return { ton: 'attention', mot: 'Attention', texte: p.soif != null && p.soif < 0.25 ? `soif${reste('soif')}` : `faim${reste('faim')}`, urgent: false };
    return { ton: 'ok', mot: 'Nominal', texte: e.vehiculeSol?.nom ? `à bord, ${e.vehiculeSol.nom}` : 'vitaux stables', urgent: false };
  }
  if (e.vaisseau && tenue) return { ton: tenue.ton, mot: 'Attention', texte: tenue.court, urgent: false };
  if (e.vaisseau) return { ton: 'ok', mot: 'Nominal', texte: coupes ? 'vaisseau posé, boucliers coupés' : 'tous les systèmes répondent', urgent: false };
  if (e.mode !== 'demo' && e.connexions.telemetrie !== 'connectee')
    return { ton: 'neutre', mot: 'En attente', texte: e.connexions.gamelog === 'lecture' ? 'journal du jeu lu, télémétrie absente' : 'le jeu ne tourne pas', urgent: false };
  return { ton: 'neutre', mot: 'En attente', texte: 'pas de vaisseau ni de vitaux pour l\'instant', urgent: false };
}

export interface Conseil {
  ton: TonEtat;
  titre: string;
  texte: string;
}

const duree = (s: number) => {
  const t = Math.max(0, Math.round(s));
  return t < 60 ? `${t} s` : `${Math.floor(t / 60)} min ${String(t % 60).padStart(2, '0')}`;
};

/** Le conseil du copilote aux commandes : une seule chose à la fois, la plus pressante. */
export function conseilCopilote(e: Pick<EtatDirect, 'alarmes' | 'vaisseau' | 'vol' | 'armes' | 'quantum' | 'mission'>, tenue: AvisTenue | null = null): Conseil | null {
  const v = e.vaisseau;
  if (!v) return null;
  if (e.alarmes?.misl === 'majeur') {
    const leurres = e.armes?.leurres.find((l) => l.genre === 'leurre')?.quantite ?? null;
    return { ton: 'danger', titre: 'Missile en approche', texte: leurres === 0 ? 'Plus de leurres : casse la trajectoire.' : 'Largue des leurres et casse la trajectoire.' };
  }
  if (v.coque != null && v.coque < SEUIL_BAS) return { ton: 'danger', titre: `Coque à ${pc(v.coque)}`, texte: 'Romps le contact et va réparer.' };
  const coupes = boucliersCoupes(v);
  if (coupes && e.vol && !e.vol.atterri) return { ton: 'attention', titre: 'Boucliers coupés', texte: 'Rallume-les avant d\'aller au contact.' };
  const face = coupes ? null : faceFaible(v.boucliers);
  if (face && face.part < SEUIL_BAS) {
    return face.adjectif
      ? { ton: 'attention', titre: `Bouclier ${face.adjectif} à ${pc(face.part)}`, texte: 'Présente une autre face le temps qu\'il remonte.' }
      : { ton: 'attention', titre: `Boucliers à ${pc(face.part)}`, texte: 'Mets de la distance le temps qu\'ils remontent.' };
  }
  if (e.vol?.boostCritique) return { ton: 'attention', titre: 'Réserve de boost à plat', texte: 'Relâche le boost pour qu\'elle se recharge.' };
  if (e.vol?.hydrogene != null && e.vol.hydrogene < 0.2) return { ton: 'attention', titre: `Hydrogène à ${pc(e.vol.hydrogene)}`, texte: 'Ravitaille avant de repartir loin.' };
  if (e.vol?.quantumCarburant != null && e.vol.quantumCarburant < 0.2) return { ton: 'attention', titre: `Carburant quantique à ${pc(e.vol.quantumCarburant)}`, texte: 'Ravitaille avant le prochain saut.' };
  if (tenue) return { ton: tenue.ton, titre: tenue.titre, texte: tenue.texte };
  const q = e.quantum;
  if (q?.etat === 'voyage') return { ton: 'info', titre: q.destination ? `Saut vers ${q.destination}` : 'Saut quantique en cours', texte: q.etaS != null ? `Arrivée dans ${duree(q.etaS)}.` : 'Arrivée en cours de calcul.' };
  if (q?.etat === 'alignement') return { ton: 'info', titre: q.destination ? `Alignement sur ${q.destination}` : 'Alignement du saut', texte: 'Garde le nez sur le repère jusqu\'au départ.' };
  if (v.portes?.ouvertes && e.vol && !e.vol.atterri) return { ton: 'attention', titre: 'Portes ouvertes en vol', texte: 'Ferme-les avant d\'accélérer.' };
  if (e.mission?.objectif) return { ton: 'info', titre: 'Prochaine étape', texte: e.mission.objectif };
  return { ton: 'ok', titre: 'Rien à signaler', texte: e.vol?.atterri ? (coupes ? 'Vaisseau posé, boucliers coupés.' : 'Vaisseau posé, systèmes prêts.') : 'Vol stable, tous les systèmes répondent.' };
}

export const NOMS_PARTIES: Record<PartieCorps, string> = {
  tete: 'Tête', torse: 'Torse', bras_gauche: 'Bras gauche', bras_droit: 'Bras droit', jambe_gauche: 'Jambe gauche', jambe_droite: 'Jambe droite',
};
export const NOMS_GRAVITES: Record<Blessure['gravite'], string> = { 1: 'légère', 2: 'modérée', 3: 'grave' };
/** Le lit médical demandé par le jeu : classe 3 pour une blessure légère, 1 pour une grave. */
export const classeLit = (b: Pick<Blessure, 'gravite'>) => 4 - b.gravite;
