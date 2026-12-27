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
export interface Entendu { texte: string; confiance?: number | null; raison?: 'court' | 'muet' | 'faible' | 'pas_ouvert' | 'panne' | 'pas_pret'; cause?: string }

/** Ce qui se dit en deux mots, la cause et quoi faire à l'écran, et la page de Windows qui aide. */
export interface PanneMicro { dire: string; aide: string; page?: 'acces' | 'son' }
const AUTRE_PANNE: PanneMicro = { dire: 'Le micro s\'est arrêté.', aide: 'Windows a coupé ce micro, même après un second essai. Débranche-le et rebranche-le, ou choisis-en un autre ci-dessous.', page: 'son' };
const PANNES_MICRO: Record<string, PanneMicro> = {
  refuse: { dire: 'Windows me refuse le micro.', aide: 'Dans la page Microphone de Windows, active « Accès au microphone » et « Autoriser les applications de bureau à accéder à votre microphone ».', page: 'acces' },
  debranche: { dire: 'Je ne trouve plus le micro.', aide: 'Ce micro a disparu de Windows. Rebranche-le ou choisis-en un autre ci-dessous.', page: 'son' },
  occupe: { dire: 'Le micro est déjà pris.', aide: 'Un autre programme garde ce micro pour lui seul. Ferme-le, puis réessaie.', page: 'son' },
  sans_son: { dire: 'Le micro n\'envoie rien.', aide: 'Windows ouvre ce micro, mais aucun son n\'en arrive. Débranche-le et rebranche-le, ou choisis-en un autre ci-dessous.', page: 'son' },
  format: { dire: 'Je ne sais pas lire ce micro.', aide: 'Son format n\'est pas pris en charge. Dans ses propriétés Windows, choisis 48 000 Hz, ou prends un autre micro.', page: 'son' },
  muet: { dire: 'Le micro ne capte rien.', aide: 'Le micro est ouvert, mais il n\'envoie que du silence. Il est sans doute coupé : regarde son bouton muet, son volume dans Windows, puis l\'autorisation du micro.', page: 'son' },
  faible: { dire: 'Je t\'entends à peine.', aide: 'Le micro marche, mais le son est presque nul. Monte son volume dans Windows ou rapproche-toi.', page: 'son' },
};
export const panneMicro = (cause?: string | null): PanneMicro => PANNES_MICRO[cause ?? ''] ?? AUTRE_PANNE;

/** Sous cette confiance du modèle, le texte est trop douteux. Choix de l'app. */
const CONFIANCE = { souple: 0, normale: 0.35, stricte: 0.6 } as const;

export type Compris =
  | { sorte: 'rien' }
  | { sorte: 'refus'; dire: string; lecture: Lecture | null }
  | { sorte: 'commande'; commande: CommandeVocale; lecture: Lecture };

export function comprendre(x: Entendu, mots: Vocabulaire, r: ReglagesVoix['commandes']): Compris {
  if (x.raison === 'court') return { sorte: 'rien' };
  if (x.raison === 'panne') return { sorte: 'refus', dire: panneMicro(x.cause).dire, lecture: null };
  if (x.raison === 'muet' || x.raison === 'faible') return { sorte: 'refus', dire: panneMicro(x.raison).dire, lecture: null };
  if (x.raison === 'pas_ouvert') return { sorte: 'refus', dire: 'Le micro s\'ouvrait encore. Attends le petit son.', lecture: null };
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

/** Ce que le Copilote répond : une phrase, un bip, ou rien. Un échec se dit toujours, sauf en « aucune ». Un effet que le vaisseau annonce lui-même ne prend qu'un bip. */
export function reponse(c: CommandeVocale, suite: Suite, mode: ReglagesVoix['commandes']['reponse'], vaisseauLeDit = false): { dire?: string; bip?: 'compris' | 'refus' } {
  if (mode === 'aucune') return {};
  const echec: Partial<Record<Suite, string>> = {
    pas_en_jeu: 'Je ne vois pas le jeu.', indisponible: 'Pas possible ici.', refusee: 'Le jeu n\'a pas voulu.', sans_effet: 'Pas de réaction du vaisseau.', deja: 'C\'est déjà fait.',
  };
  if (echec[suite]) return mode === 'bip' ? { bip: suite === 'deja' ? 'compris' : 'refus' } : { dire: echec[suite] };
  if (mode === 'verifiee' && suite === 'faite' && c.fait) return vaisseauLeDit ? { bip: 'compris' } : { dire: c.fait };
  if (mode === 'courte') return { dire: 'Reçu.' };
  return { bip: 'compris' };
}

/** Les phrases qui reviennent toujours : fabriquées d'avance, elles partent sans attente. */
export const PHRASES_FIXES = [
  'Le micro ne capte rien.', 'Je t\'entends à peine.', 'Le micro s\'ouvrait encore. Attends le petit son.', 'Je ne suis pas encore prêt.', 'Je n\'ai rien entendu.', 'Cette commande est coupée.', 'Je ne suis pas sûr, redis-le.', 'Pas compris.',
  'Je ne vois pas le jeu.', 'Pas possible ici.', 'Le jeu n\'a pas voulu.', 'Pas de réaction du vaisseau.', 'C\'est déjà fait.', 'Reçu.',
];
