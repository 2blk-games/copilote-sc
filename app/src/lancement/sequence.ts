// La séquence de lancement : des étapes indépendantes, déroulées dans l'ordre (ADR 0017).
// Ajouter une étape = un fichier qui rend une `Etape`, et une ligne dans `etapes.ts`.
import type { Component } from 'svelte';
import type { Outil } from '../lib/outils';

/** `a_faire` : l'app sait le régler seule. `attention` : à savoir, sans arrêter la séquence.
 *  `probleme` : il faut le joueur. `absent` : l'outil n'est pas installé, l'étape est sautée. */
export type Statut = 'pret' | 'a_faire' | 'attention' | 'probleme' | 'absent';

export interface Correction { nom: string; faire: () => Promise<unknown> | unknown; danger?: boolean }

/** Rend faux si une autre étape est en cours : rien n'a alors été fait. */
export type Agir = (faire: Correction['faire']) => Promise<boolean>;

export interface Constat {
  statut: Statut;
  /** Une phrase courte, lue dans la liste des étapes. */
  resume: string;
  detail?: string;
  corrections?: Correction[];
}

export interface Etape {
  id: string;
  nom: string;
  /** Pourquoi cette étape compte, en une phrase. */
  pourquoi: string;
  ordre: number;
  /** Étape montrée seulement au joueur qui utilise cet outil ; absent = pour tout le monde. */
  outil?: Outil;
  /** Un problème ici arrête la séquence : la suite ne servirait à rien. */
  bloquante: boolean;
  /** Regarde sans rien changer sur le PC. */
  verifier: () => Promise<Constat>;
  /** Règle l'étape. Peut être rejouée sans dégât. N'envoie rien au jeu et n'écrit jamais dans ses fichiers :
   *  un réglage du jeu est un geste à part, dans les corrections (ADR 0036). */
  preparer?: () => Promise<unknown>;
  /** Préparée aussi quand elle est déjà prête, si le joueur vient de cliquer : il attend de voir le résultat. */
  memePrete?: boolean;
  /** Temps laissé à un programme pour s'ouvrir après `preparer`. */
  delaiMs?: number;
  /** Ce que montre la fiche de l'étape choisie, sous ses gestes. `agir` exécute un geste du joueur puis relit l'étape. */
  panneau?: Component<{ agir: Agir }>;
  /** Un mot de plus dans la liste, qui n'empêche pas l'étape d'être prête (« 16.2 disponible »). */
  signal?: () => string | null;
}

export const messageDe = (e: unknown) => (e instanceof Error ? e.message : String(e));

export async function verifier(e: Etape): Promise<Constat> {
  try {
    return await e.verifier();
  } catch (err) {
    return { statut: 'probleme', resume: messageDe(err) };
  }
}

export interface Options {
  /** Appelé à chaque changement : `null` = l'étape est en cours. */
  suivre: (id: string, c: Constat | null) => void;
  /** Lancée à l'ouverture de l'app, sans clic du joueur. */
  auto?: boolean;
  attendre?: (ms: number) => Promise<void>;
}

const INTERVALLE = 700;
const dormir = (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms));

/** Prépare une étape et rend son constat final. */
export async function preparerEtape(e: Etape, { auto = false, attendre = dormir }: Partial<Options> = {}): Promise<Constat> {
  let c = await verifier(e);
  const utile = c.statut === 'a_faire' || (c.statut === 'pret' && e.memePrete && !auto);
  if (!utile || !e.preparer) return c;
  try {
    await e.preparer();
  } catch (err) {
    return { ...c, statut: 'probleme', resume: messageDe(err) };
  }
  c = await verifier(e);
  for (let reste = e.delaiMs ?? 0; c.statut === 'a_faire' && reste > 0; reste -= INTERVALLE) {
    await attendre(INTERVALLE);
    c = await verifier(e);
  }
  return c;
}

/** Déroule tout. Rend l'étape qui a arrêté la séquence, ou null si elle est allée au bout. */
export async function derouler(etapes: Etape[], o: Options): Promise<Etape | null> {
  for (const e of [...etapes].sort((a, b) => a.ordre - b.ordre)) {
    o.suivre(e.id, null);
    const c = await preparerEtape(e, o);
    o.suivre(e.id, c);
    if (e.bloquante && (c.statut === 'probleme' || c.statut === 'a_faire')) return e;
  }
  return null;
}
