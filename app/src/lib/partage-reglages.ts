// Les réglages du Copilote dans un fichier (ADR 0043). Sans effet : tout se teste.
// Une liste blanche : seul ce qui est décrit dans CHAMPS sort du PC ou y entre. Un réglage ajouté demain
// reste dehors tant qu'on ne l'a pas décrit ici, et une valeur qui ne passe pas `valide` est laissée de côté.
import { PALIERS_POSSIBLES, POINTS_DEPART } from '@copilote/domaine';
import type { ReglagesVoix } from '@copilote/voix';
import type { VaisseauPossede } from '@copilote/equipement';
import type { Settings } from '@copilote/trading';
import type { Config, ReglagesIa } from './api';
import { MODULES, RETIRABLES } from './modules';
import { BOUTONS } from './boutons';
import { MARQUES } from './couleurs';
import { nomRaccourci, RACCOURCIS_JEU } from './raccourcis';
import type { Reglages } from './reglages.svelte';

/** Tous les réglages du moment, tels que les écrans les tiennent. */
export interface Photo {
  reglages: Reglages;
  voix: ReglagesVoix;
  lancement: { auto: boolean; lanceur: boolean; ignores: string[]; sautees: string[] };
  config: Partial<Config>;
  favoris: string[];
  trading: Settings;
  minage: { vaisseau: string; equipements: Record<string, unknown>; lectureAuto: boolean };
  sol: string;
  ia: ReglagesIa | null;
  flotte: VaisseauPossede[];
  plans: { rangs: Record<string, string>; manuels: Record<string, boolean>; chasse: string[]; coches: Record<string, number[]> };
  bugs: { actif: boolean; prevenir: boolean; enLigne: boolean; masques: string[] };
}

export type Groupe = 'fonctions' | 'affichage' | 'touches' | 'voix' | 'metiers' | 'materiel' | 'ia' | 'affaires';
/** `perso` : n'a de sens que pour la même personne, sur un autre PC. */
export const GROUPES: { id: Groupe; nom: string; aide: string; perso?: true }[] = [
  { id: 'fonctions', nom: 'Fonctions', aide: 'Les écrans du menu et ce que le Copilote fait tout seul.' },
  { id: 'affichage', nom: 'Affichage', aide: 'Le HUD, la couleur, les panneaux masqués, le contrôle de départ et tes actions favorites.' },
  { id: 'touches', nom: 'Raccourcis clavier', aide: 'Les touches qui marchent pendant le jeu.' },
  { id: 'voix', nom: 'Voix', aide: 'Les annonces, les commandes vocales et leur ton.' },
  { id: 'metiers', nom: 'Trading et minage', aide: 'Vaisseau, budget, zones et équipement de minage.' },
  { id: 'materiel', nom: 'Ce que tu utilises', aide: 'Joystick, webcam, voix, boutons des sticks et étapes de lancement.', perso: true },
  { id: 'ia', nom: 'Assistant IA', aide: 'Le modèle et le plafond du mois, sans la clé.', perso: true },
  { id: 'affaires', nom: 'Flotte et plans', aide: 'Tes vaisseaux, tes plans et tes rangs, tels que tu les as notés.', perso: true },
];

interface Type { valide: (v: unknown) => boolean; dire: (v: never) => string }
export interface Champ extends Type { id: string; groupe: Groupe; nom: string; lire: (p: Photo) => unknown; poser: (p: Photo, v: unknown) => void; /** Porte du texte écrit par le joueur, à nettoyer avant de sortir. */ libre?: true }

const objet = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const nombreDans = (v: unknown, min: number, max: number) => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;
const cleSure = (c: string) => c.length <= 120 && !['__proto__', 'constructor', 'prototype'].includes(c);
const court = (v: unknown, max = 120): v is string => typeof v === 'string' && v.length <= max;
const s = (n: number) => (n > 1 ? 's' : '');
const fr = (n: number) => n.toLocaleString('fr-FR', { maximumFractionDigits: 2 });

const OUI_NON: Type = { valide: (v) => typeof v === 'boolean', dire: (v: boolean) => (v ? 'oui' : 'non') };
const parmi = (noms: Record<string, string>): Type => ({ valide: (v) => (typeof v === 'string' || typeof v === 'number') && Object.hasOwn(noms, v), dire: (v: string) => noms[v] ?? String(v) });
const nombre = (min: number, max: number, unite = ''): Type => ({ valide: (v) => nombreDans(v, min, max), dire: (v: number) => `${fr(v)}${unite && ` ${unite}`}` });
const POURCENT: Type = { valide: (v) => nombreDans(v, 0, 1), dire: (v: number) => `${Math.round(v * 100)} %` };
const liste = (bon: (x: unknown) => boolean, nommer: (l: string[]) => string): Type => ({ valide: (v) => Array.isArray(v) && v.length <= 500 && v.every(bon), dire: nommer });
const table = (bon: (x: unknown) => boolean, dire: (v: Record<string, never>) => string): Type =>
  ({ valide: (v) => objet(v) && Object.keys(v).length <= 1000 && Object.entries(v).every(([c, x]) => cleSure(c) && bon(x)), dire });
const compter = (un: string, plusieurs: string, aucun = 'aucun') => (n: number) => (n ? `${n} ${n > 1 ? plusieurs : un}` : aucun);
const enNoms = (noms: Record<string, string>, vide: string) => (l: string[]) => (l.length ? l.map((x) => noms[x] ?? x).join(', ') : vide);
const allumees = (v: Record<string, boolean>) => {
  const t = Object.values(v), oui = t.filter(Boolean).length;
  return t.length ? `${oui} allumée${s(oui)} et ${t.length - oui} coupée${s(t.length - oui)} à la main` : 'celles du niveau';
};

/** La même règle que l'écran des raccourcis : une touche prise à tout Windows ne doit pas voler l'écriture. */
export const toucheSure = (t: unknown) => typeof t === 'string'
  && (t === '' || /^(?:F(?:[1-9]|1[0-9]|2[0-4])|Insert|Pause|ScrollLock)$/.test(t) && t !== 'F12' || (/^(?:Ctrl\+)?(?:Alt\+)?(?:Shift\+)?[A-Za-z0-9]{1,16}$/.test(t) && (/Alt\+/.test(t) || /Ctrl\+Shift\+/.test(t)) && !/Alt\+(?:F4|Space)$|Ctrl\+Alt\+(?:Delete|[A-Z0-9])$/.test(t)));

const deCle = (o: Record<string, unknown>, cles: string[]) => Object.fromEntries(cles.filter((c) => o[c] !== undefined && o[c] !== null).map((c) => [c, o[c]]));

/** Un réglage qui se lit et s'écrit au bout d'un chemin de la photo : `reglages.hud.ancre`. */
function champ(chemin: string, groupe: Groupe, nom: string, type: Type, libre?: true): Champ {
  const pas = chemin.split('.'), fin = pas.pop()!;
  const parent = (p: Photo) => pas.reduce<Record<string, unknown> | null>((o, c) => (o && objet(o[c]) ? (o[c] as Record<string, unknown>) : null), p as unknown as Record<string, unknown>);
  return { id: chemin, groupe, nom, ...type, libre, lire: (p) => parent(p)?.[fin], poser: (p, v) => { const o = parent(p); if (o) o[fin] = v; } };
}

const NOMS_MODULES = Object.fromEntries(MODULES.map((m) => [m.id, m.nom]));
const RETIRABLE = new Set(RETIRABLES.map((m) => m.id));
const NOMS_RACCOURCIS = Object.fromEntries(RACCOURCIS_JEU.map((r) => [r.id, r.nom]));
const NOMS_BOUTONS = Object.fromEntries(BOUTONS.map((b) => [b.id, b.nom]));
const NOMS_ETAPES: Record<string, string> = { sticks: 'Sticks', hidhide: 'HidHide', gremlin: 'Joystick Gremlin', essai: 'Ce que voit le jeu', commandes: 'Commandes du jeu', visage: 'Webcam', lien: 'Lien avec le jeu', jeu: 'Star Citizen' };
const ANCRES: Record<string, string> = { 'haut-gauche': 'en haut à gauche', 'haut-centre': 'en haut au centre', 'haut-droite': 'en haut à droite', 'milieu-gauche': 'au milieu à gauche', 'milieu-droite': 'au milieu à droite', 'bas-gauche': 'en bas à gauche', 'bas-centre': 'en bas au centre', 'bas-droite': 'en bas à droite' };
const NOMS_DEPART: Record<string, string> = Object.fromEntries(POINTS_DEPART.map((p) => [p.id, p.nom]));
const COULEURS = { glacier: 'bleu glacier', vaisseau: 'celle du vaisseau', ...Object.fromEntries(Object.entries(MARQUES).map(([c, m]) => [c, m.nom])) };
const identifiant = (x: unknown) => typeof x === 'string' && /^[\w-]{1,120}$/.test(x);

const VAISSEAU = ['ship', 'shipName', 'cap', 'maxbox', 'qspeed', 'spool'];
const plansCount = compter('plan', 'plans');

export const CHAMPS: Champ[] = [
  champ('reglages.horsMenu', 'fonctions', 'Écrans retirés du menu', liste((x) => RETIRABLE.has(x as string), enNoms(NOMS_MODULES, 'aucun'))),
  champ('reglages.ongletAuto', 'fonctions', 'Le tableau de bord suit ce que tu fais', OUI_NON),
  champ('reglages.auto.raccourcis', 'fonctions', 'Raccourcis clavier pendant le jeu', OUI_NON),
  champ('reglages.auto.controle', 'fonctions', 'Se contrôler après une mise à jour du jeu', OUI_NON),
  champ('reglages.auto.maj', 'fonctions', 'Chercher une nouvelle version', OUI_NON),
  champ('reglages.auto.outils', 'fonctions', 'Chercher les versions de Joystick Gremlin et HidHide', OUI_NON),
  champ('bugs.actif', 'fonctions', 'Bugs connus du jeu sur les écrans', OUI_NON),
  champ('bugs.prevenir', 'fonctions', 'Prévenir quand un bug connu te concerne', OUI_NON),
  champ('bugs.enLigne', 'fonctions', 'Relire la liste des bugs une fois par jour', OUI_NON),
  champ('config.sansBoiteNoire', 'fonctions', 'Ne pas garder la dernière minute avant une perte', OUI_NON),
  champ('config.sansAutonomie', 'fonctions', 'Ne pas estimer le temps restant (oxygène, faim, soif)', OUI_NON),
  champ('config.modelesSurDemande', 'fonctions', 'Modèles 3D seulement sur demande', OUI_NON),

  champ('reglages.hud.actif', 'affichage', 'HUD sur le jeu', OUI_NON),
  champ('reglages.hud.ancre', 'affichage', 'Place du HUD', parmi(ANCRES)),
  champ('reglages.hud.marge', 'affichage', 'Écart du HUD au bord', nombre(0, 1000, 'px')),
  champ('reglages.hud.forme', 'affichage', 'Forme du HUD', parmi({ complet: 'complet', bande: 'une seule ligne' })),
  champ('reglages.couleur', 'affichage', 'Couleur du Copilote', parmi(COULEURS)),
  champ('reglages.depart.coupes', 'affichage', 'Points de départ non vérifiés', liste((x) => typeof x === 'string' && Object.hasOwn(NOMS_DEPART, x), enNoms(NOMS_DEPART, 'aucun'))),
  champ('reglages.depart.carburantMin', 'affichage', 'Carburant voulu au départ', POURCENT),
  champ('reglages.depart.decocher', 'affichage', 'Décocher la liste de départ une fois en l\'air', OUI_NON),
  champ('reglages.masques', 'affichage', 'Panneaux masqués', table((x) => Array.isArray(x) && x.length <= 100 && x.every(identifiant), (v: Record<string, string[]>) => compter('panneau', 'panneaux')(Object.values(v).flat().length))),
  champ('bugs.masques', 'affichage', 'Bugs du jeu masqués', liste(identifiant, (l) => compter('bug', 'bugs')(l.length))),
  champ('favoris', 'affichage', 'Actions favorites', liste(identifiant, (l) => compter('action', 'actions', 'aucune')(l.length))),
  champ('config.masquerCaptures', 'affichage', 'Fenêtres cachées des captures et du streaming', OUI_NON),

  champ('reglages.raccourcis', 'touches', 'Touches changées', table(toucheSure, (v: Record<string, string>) => {
    const l = Object.entries(v).filter(([c]) => NOMS_RACCOURCIS[c]);
    return l.length ? l.map(([c, t]) => `${NOMS_RACCOURCIS[c]} : ${t ? nomRaccourci(t) : 'aucune'}`).join(', ') : 'celles d\'origine';
  })),

  champ('voix.active', 'voix', 'Annonces vocales', OUI_NON),
  champ('voix.niveau', 'voix', 'Ce qu\'elle annonce', parmi({ discret: 'discret', normal: 'normal', bavard: 'bavard' })),
  champ('voix.choix', 'voix', 'Annonces choisies', table((x) => typeof x === 'boolean', allumees)),
  champ('voix.phrases', 'voix', 'Phrases', parmi({ courtes: 'courtes', completes: 'complètes' })),
  champ('voix.moteur', 'voix', 'Genre de voix', parmi({ windows: 'celle de Windows', naturelle: 'naturelle' })),
  champ('voix.timbre', 'voix', 'Timbre', { valide: (v) => Number.isInteger(v) && nombreDans(v, 0, 9), dire: (v: number) => `n° ${v + 1}` }),
  champ('voix.vitesse', 'voix', 'Vitesse', nombre(0.5, 2, '×')),
  champ('voix.volume', 'voix', 'Volume', POURCENT),
  champ('voix.ecart', 'voix', 'Calme entre deux annonces', nombre(0, 600, 's')),
  champ('voix.laisserParlerVaisseau', 'voix', 'Ne pas répéter ce que dit déjà le vaisseau', OUI_NON),
  champ('voix.calmeEnCombat', 'voix', 'Au combat, seulement les dangers', OUI_NON),
  champ('voix.paliers', 'voix', 'Hauteurs dites en se posant', liste((x) => (PALIERS_POSSIBLES as readonly number[]).includes(x as number), (l) => (l.length ? l.map((m) => `${m} m`).join(', ') : 'aucune'))),
  champ('voix.commandes.actives', 'voix', 'Commandes vocales', OUI_NON),
  champ('voix.commandes.touche', 'voix', 'Touche à tenir pour parler', { valide: (v) => court(v, 40) && /^[\w+]*$/.test(v), dire: (v: string) => (v ? nomRaccourci(v) : 'aucune') }),
  champ('voix.commandes.certitude', 'voix', 'Écoute', parmi({ souple: 'souple', normale: 'normale', stricte: 'stricte' })),
  champ('voix.commandes.reponse', 'voix', 'Réponse à une commande', parmi({ verifiee: 'vérifiée', courte: 'courte', bip: 'un bip', aucune: 'aucune' })),
  champ('voix.commandes.bip', 'voix', 'Son du micro', OUI_NON),
  champ('voix.commandes.choix', 'voix', 'Commandes choisies', table((x) => typeof x === 'boolean', allumees)),
  champ('voix.commandes.phrases', 'voix', 'Phrases ajoutées', table((x) => Array.isArray(x) && x.length <= 50 && x.every((p) => court(p)), (v: Record<string, string[]>) => compter('phrase', 'phrases', 'aucune')(Object.values(v).flat().length)), true),

  { id: 'trading.vaisseau', groupe: 'metiers', nom: 'Vaisseau de commerce',
    valide: (v) => objet(v) && Object.keys(v).every((c) => VAISSEAU.includes(c)) && nombreDans(v.cap, 0, 100_000) && nombreDans(v.maxbox, 1, 32)
      && [v.qspeed, v.spool].every((x) => x === undefined || nombreDans(x, 0, 1e6)) && (v.ship === undefined || court(v.ship, 40) || nombreDans(v.ship, 0, 1e6)) && (v.shipName === undefined || court(v.shipName)),
    dire: (v: Partial<Settings>) => `${v.ship && v.shipName ? `${v.shipName}, ` : ''}${fr(v.cap ?? 0)} SCU`,
    lire: (p) => deCle(p.trading as unknown as Record<string, unknown>, VAISSEAU), poser: (p, v) => { Object.assign(p.trading, v); } },
  champ('trading.budget', 'metiers', 'Budget par trajet', { valide: (v) => nombreDans(v, 0, 1e12), dire: (v: number) => (v ? `${fr(v)} aUEC` : 'sans limite') }),
  champ('trading.riskcap', 'metiers', 'Mise au plus sur une route risquée', nombre(0, 1e12, 'aUEC')),
  champ('trading.zone', 'metiers', 'Zones de commerce', parmi({ 0: 'Stanton', 1: 'Stanton et Nyx', 2: 'partout, Pyro compris' })),
  champ('trading.auto', 'metiers', 'Seulement le chargement automatique', OUI_NON),
  champ('trading.gate', 'metiers', 'Éviter les stations Gateway', OUI_NON),
  champ('trading.hidelow', 'metiers', 'Masquer les routes peu sûres', OUI_NON),
  champ('minage.vaisseau', 'metiers', 'Vaisseau de minage', { valide: (v) => v === '' || identifiant(v), dire: (v: string) => v.replaceAll('_', ' ') || 'celui où tu es' }),
  champ('minage.equipements', 'metiers', 'Équipement de minage', table((x) => Array.isArray(x) && x.length <= 12 && x.every((t) => objet(t) && court(t.laser) && Array.isArray(t.modules) && t.modules.length <= 12 && t.modules.every((m) => court(m)) && Object.keys(t).every((c) => ['laser', 'modules', 'eteinte'].includes(c))), (v) => compter('vaisseau réglé', 'vaisseaux réglés')(Object.keys(v).length))),
  champ('minage.lectureAuto', 'metiers', 'Lire le scan à l\'écran', OUI_NON),
  champ('sol', 'metiers', 'Minage au sol', parmi({ main: 'à la main', roc: 'au ROC' })),

  champ('reglages.outils.sticks', 'materiel', 'Joystick, HOTAS ou sticks', OUI_NON),
  champ('reglages.outils.webcam', 'materiel', 'Webcam', OUI_NON),
  champ('reglages.outils.voix', 'materiel', 'Voix du Copilote', OUI_NON),
  champ('reglages.boutons.actif', 'materiel', 'Pages sur les boutons des sticks', OUI_NON),
  champ('reglages.boutons.choix', 'materiel', 'Boutons changés', table((x) => typeof x === 'string' && /^[\w-]{0,60}$/.test(x), (v: Record<string, string>) => {
    const l = Object.keys(v).filter((c) => NOMS_BOUTONS[c]);
    return l.length ? l.map((c) => NOMS_BOUTONS[c]).join(', ') : 'ceux d\'origine';
  })),
  champ('lancement.auto', 'materiel', 'Tout préparer à l\'ouverture', OUI_NON),
  champ('lancement.lanceur', 'materiel', 'Finir par ouvrir le lanceur RSI', OUI_NON),
  champ('lancement.sautees', 'materiel', 'Étapes laissées de côté', liste((x) => typeof x === 'string' && Object.hasOwn(NOMS_ETAPES, x), enNoms(NOMS_ETAPES, 'aucune'))),

  champ('ia.modele', 'ia', 'Modèle', parmi({ econome: 'économe', equilibre: 'équilibré', precis: 'précis' })),
  champ('ia.plafondUsd', 'ia', 'Plafond du mois', nombre(0, 500, '$')),
  champ('ia.web', 'ia', 'Recherche sur le web', OUI_NON),

  champ('flotte', 'affaires', 'Ma flotte', { valide: (v) => Array.isArray(v) && v.length <= 300 && v.every((x) => objet(x) && identifiant(x.cle) && identifiant(x.id) && court(x.surnom) && court(x.note, 2000) && typeof x.ajouteLe === 'number' && objet(x.choix) && Object.entries(x.choix).every(([r, c]) => /^\d+$/.test(r) && court(c))), dire: (l: unknown[]) => compter('vaisseau', 'vaisseaux')(l.length) }, true),
  champ('plans.manuels', 'affaires', 'Plans notés à la main', table((x) => typeof x === 'boolean', (v) => plansCount(Object.keys(v).length))),
  champ('plans.chasse', 'affaires', 'Ma chasse', liste((x) => court(x) && /^(plan|wikelo):/.test(x), (l) => compter('objectif', 'objectifs')(l.length))),
  champ('plans.coches', 'affaires', 'Matières déjà réunies', table((x) => Array.isArray(x) && x.length <= 200 && x.every((n) => nombreDans(n, 0, 1e4)), (v) => compter('liste', 'listes', 'aucune')(Object.keys(v).length))),
  champ('plans.rangs', 'affaires', 'Mes rangs', table((x) => court(x), (v) => compter('rang', 'rangs')(Object.keys(v).length))),
];

const PERSO = new Set(GROUPES.filter((g) => g.perso).map((g) => g.id));
export type Destinataire = 'moi' | 'autre';
/** Ce qui sort pour ce destinataire. À quelqu'un d'autre : ni ton matériel, ni tes affaires, ni un texte écrit par toi. */
export const champsPour = (pour: Destinataire) => CHAMPS.filter((c) => pour === 'moi' || (!PERSO.has(c.groupe) && !c.libre));

export interface Fichier { copilote: 'reglages'; format: 1; pour: Destinataire; version: string; cree_le: string; choix: Record<string, unknown> }

const copie = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

export function exporter(photo: Photo, pour: Destinataire, version: string, jour: string): Fichier {
  const choix: Record<string, unknown> = {};
  for (const c of champsPour(pour)) {
    const v = c.lire(photo);
    if (v !== undefined && v !== null && c.valide(v)) choix[c.id] = copie(v);
  }
  return { copilote: 'reglages', format: 1, pour, version, cree_le: jour, choix };
}

/** Passe chaque texte écrit par le joueur dans `nettoyer` (pseudo, adresses). Les identifiants du jeu n'y passent pas. */
export async function nettoyerTextes(f: Fichier, nettoyer: (t: string) => Promise<string>): Promise<Fichier> {
  const r = copie(f);
  const flotte = r.choix.flotte as VaisseauPossede[] | undefined;
  for (const v of flotte ?? []) {
    if (v.surnom) v.surnom = (await nettoyer(v.surnom)).slice(0, 120);
    if (v.note) v.note = (await nettoyer(v.note)).slice(0, 2000);
  }
  const phrases = r.choix['voix.commandes.phrases'] as Record<string, string[]> | undefined;
  for (const l of Object.values(phrases ?? {})) for (const [i, p] of l.entries()) l[i] = (await nettoyer(p)).slice(0, 120);
  return r;
}

export interface Lu { fichier: Fichier; /** Réglages que cette version ne connaît pas ou refuse. */ ecartes: number }

/** Relit un fichier choisi par le joueur. Lève une phrase à lui montrer si ce n'en est pas un. */
export function lireFichier(texte: string): Lu {
  let o: unknown;
  try { o = JSON.parse(texte.replace(/^\uFEFF/, '')); } catch { throw new Error('Ce fichier ne se lit pas : il est abîmé, ou ce n\'est pas un fichier de réglages.'); }
  if (!objet(o) || o.copilote !== 'reglages' || !objet(o.choix)) throw new Error('Ce n\'est pas un fichier de réglages du Copilote.');
  if (o.format !== 1) throw new Error('Ce fichier vient d\'une version plus récente du Copilote. Mets le tien à jour, puis recommence.');
  const choix: Record<string, unknown> = {};
  for (const c of CHAMPS) if (Object.hasOwn(o.choix, c.id) && c.valide(o.choix[c.id])) choix[c.id] = o.choix[c.id];
  const texteCourt = (v: unknown) => (court(v, 40) ? v : '');
  return {
    fichier: { copilote: 'reglages', format: 1, pour: o.pour === 'moi' ? 'moi' : 'autre', version: texteCourt(o.version), cree_le: texteCourt(o.cree_le), choix },
    ecartes: Object.keys(o.choix).length - Object.keys(choix).length,
  };
}

/** Égalité de contenu, sans tenir compte de l'ordre des clés. */
function empreinte(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(empreinte).join()}]`;
  if (objet(v)) return `{${Object.keys(v).sort().map((c) => `${JSON.stringify(c)}:${empreinte(v[c])}`).join()}}`;
  return JSON.stringify(v) ?? 'null';
}

export interface Changement { champ: Champ; avant: string; apres: string }
export const direValeur = (c: Champ, v: unknown) => (v === undefined || v === null ? 'pas choisi' : c.dire(v as never));

/** Ce que ce fichier changerait ici, groupe par groupe. */
export function comparer(photo: Photo, f: Fichier): { id: Groupe; nom: string; changements: Changement[] }[] {
  return GROUPES.map((g) => ({
    id: g.id, nom: g.nom,
    changements: CHAMPS.filter((c) => c.groupe === g.id && Object.hasOwn(f.choix, c.id)).flatMap((c) => {
      const avant = c.lire(photo), apres = f.choix[c.id];
      // L'IA sans réponse du moteur : rien à comparer, et rien à écrire.
      if ((c.groupe === 'ia' && !photo.ia) || empreinte(avant) === empreinte(apres)) return [];
      const [a, b] = [direValeur(c, avant), direValeur(c, apres)];
      return [{ champ: c, avant: a, apres: a === b ? `${b}, mais pas les mêmes` : b }];
    }),
  })).filter((g) => g.changements.length);
}

/** La photo avec ces groupes repris du fichier. Le reste ne bouge pas. */
export function appliquer(photo: Photo, f: Fichier, groupes: Groupe[]): Photo {
  const r = copie(photo);
  for (const c of CHAMPS) if (groupes.includes(c.groupe) && Object.hasOwn(f.choix, c.id)) c.poser(r, copie(f.choix[c.id]));
  return r;
}

/** Pour le rapport de souci : les réglages de fonctionnement, en mots. Ni budget, ni flotte. */
export const enMots = (photo: Photo): [string, string][] =>
  CHAMPS.filter((c) => ['fonctions', 'affichage', 'touches', 'voix', 'materiel'].includes(c.groupe)).map((c) => [c.nom, direValeur(c, c.lire(photo))]);
