// Du texte entendu à ce qu'il faut faire : fonctions pures, essayables sans micro ni jeu.
// Une phrase lance une action au plus, et rien ne part si l'on n'est pas sûr (ADR 0032).
import type { EtatDirect } from '@copilote/domaine';
import { commandeVocale, enJeu, lireReglages, reconnaitre, type CommandeVocale, type Lecture, type ReglagesVoix, type Vocabulaire } from '@copilote/voix';
import type { StatutAction } from './api';

/** Avant la 0.11.13, les alertes vocales étaient dans les réglages généraux : on garde ce que le joueur avait choisi. */
export function reprendreAnciens(r: { voix?: boolean; voixCoupees?: string[]; volume?: number }): ReglagesVoix {
  return lireReglages({
    active: r.voix ?? false,
    // Celui qui avait les huit alertes garde à peu près la même chose : les dangers seuls.
    ...(r.voix ? { niveau: 'discret' } : {}),
    volume: r.volume ?? 1,
    choix: Object.fromEntries((r.voixCoupees ?? []).map((id) => [id, false])),
  });
}

/** Ce que le moteur rend quand le bouton est relâché. */
export interface Entendu { texte: string; confiance?: number | null; raison?: 'court' | 'muet' | 'pas_pret' }

/** Sous cette confiance du modèle, le texte est trop douteux. Choix de l'app. */
const CONFIANCE = { souple: 0, normale: 0.35, stricte: 0.6 } as const;

export type Compris =
  | { sorte: 'rien' }
  | { sorte: 'refus'; dire: string; lecture: Lecture | null }
  | { sorte: 'commande'; commande: CommandeVocale; lecture: Lecture };

export function comprendre(x: Entendu, mots: Vocabulaire, r: ReglagesVoix['commandes']): Compris {
  if (x.raison === 'court') return { sorte: 'rien' };
  if (x.raison === 'muet') return { sorte: 'refus', dire: 'Le micro ne capte rien.', lecture: null };
  if (x.raison === 'pas_pret') return { sorte: 'refus', dire: 'Je ne suis pas encore prêt.', lecture: null };
  const lecture = reconnaitre(x.texte, mots, r.certitude);
  if (lecture.raison === 'vide') return { sorte: 'refus', dire: 'Je n\'ai rien entendu.', lecture };
  if (lecture.raison === 'coupee') return { sorte: 'refus', dire: 'Cette commande est coupée.', lecture };
  if (lecture.raison === 'hesitation') return { sorte: 'refus', dire: 'Je ne suis pas sûr, redis-le.', lecture };
  const commande = lecture.commande && commandeVocale(lecture.commande.id);
  if (!commande || (x.confiance ?? 1) < CONFIANCE[r.certitude]) return { sorte: 'refus', dire: 'Pas compris.', lecture };
  return { sorte: 'commande', commande, lecture };
}

export type Suite =
  /** Rien n'a été envoyé. */
  | 'deja' | 'pas_en_jeu' | 'indisponible' | 'refusee'
  /** Envoyé, puis : vu dans la télémétrie, pas vu, ou impossible à voir. */
  | 'faite' | 'sans_effet' | 'envoyee';

export interface Outils {
  etat: () => EtatDirect;
  envoyer: () => Promise<StatutAction>;
  attendre: (ms: number) => Promise<void>;
}

const PAS_MS = 200;
/** Un train ou une porte met quelques secondes. */
export const PATIENCE_MS = 7000;

/** Envoie l'action, une fois, puis regarde si le vaisseau a changé. */
export async function executer(c: CommandeVocale, o: Outils, verifier: boolean): Promise<Suite> {
  if (!enJeu(o.etat())) return 'pas_en_jeu';
  if (c.atteint?.(o.etat()) === true) return 'deja';
  let statut: StatutAction;
  try {
    statut = await o.envoyer();
  } catch {
    return 'refusee';
  }
  if (statut === 'carte_inactive') return 'indisponible';
  if (statut !== 'ok') return 'refusee';
  if (!verifier || !c.atteint || c.atteint(o.etat()) === null) return 'envoyee';
  for (let t = 0; t < PATIENCE_MS; t += PAS_MS) {
    await o.attendre(PAS_MS);
    if (c.atteint(o.etat()) === true) return 'faite';
  }
  return 'sans_effet';
}

/** Ce que le Copilote répond : une phrase, un bip, ou rien. Un échec se dit toujours, sauf en « aucune ». */
export function reponse(c: CommandeVocale, suite: Suite, mode: ReglagesVoix['commandes']['reponse']): { dire?: string; bip?: 'compris' | 'refus' } {
  if (mode === 'aucune') return {};
  const echec: Partial<Record<Suite, string>> = {
    pas_en_jeu: 'Je ne vois pas le jeu.', indisponible: 'Pas possible ici.', refusee: 'Le jeu n\'a pas voulu.', sans_effet: 'Pas de réaction du vaisseau.', deja: 'C\'est déjà fait.',
  };
  if (echec[suite]) return mode === 'bip' ? { bip: suite === 'deja' ? 'compris' : 'refus' } : { dire: echec[suite] };
  if (mode === 'verifiee' && suite === 'faite' && c.fait) return { dire: c.fait };
  if (mode === 'courte') return { dire: 'Reçu.' };
  return { bip: 'compris' };
}

/** Les phrases qui reviennent toujours : fabriquées d'avance, elles partent sans attente. */
export const PHRASES_FIXES = [
  'Le micro ne capte rien.', 'Je ne suis pas encore prêt.', 'Je n\'ai rien entendu.', 'Cette commande est coupée.', 'Je ne suis pas sûr, redis-le.', 'Pas compris.',
  'Je ne vois pas le jeu.', 'Pas possible ici.', 'Le jeu n\'a pas voulu.', 'Pas de réaction du vaisseau.', 'C\'est déjà fait.', 'Reçu.',
];
