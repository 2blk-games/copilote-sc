// Lecture d'un profil Joystick Gremlin (version 14, R14/R15) : quel bouton physique de quel stick
// envoie quelle entrée vJoy, dans quel mode. L'app ne modifie jamais ce fichier.
import { analyser, enfant, enfants, type Noeud } from './xml';

export type Cote = 'G' | 'D';
/** `court` et `long` : appui bref ou maintenu, tranché par Joystick Gremlin (action « Tempo »). */
export type AppuiGremlin = 'direct' | 'court' | 'long';
export type Direction = 'haut' | 'bas' | 'gauche' | 'droite' | 'centre';

export interface SortieVjoy {
  vjoy: number;
  genre: 'bouton' | 'axe' | 'chapeau';
  numero: number;
  appui: AppuiGremlin;
  /** Sortie envoyée par une macro (suite de touches), pas par un simple renvoi. */
  macro?: boolean;
  /** Axe lu comme un bouton : la sortie part quand l'axe arrive en butée basse (-1) ou haute (+1). */
  butee?: -1 | 1;
  /** Chapeau lu comme des boutons : la direction qui envoie cette sortie. */
  direction?: Direction;
}

export interface ChangementMode { cible: string | null; temporaire: boolean; appui: AppuiGremlin }

export interface EntreeGremlin {
  cote: Cote | null;
  peripherique: string;
  genre: 'bouton' | 'axe' | 'chapeau';
  numero: number;
  mode: string;
  vjoy: SortieVjoy[];
  modes: ChangementMode[];
  /** L'entrée pilote la souris (vue libre) au lieu d'un axe vJoy. */
  souris: boolean;
  /** L'entrée envoie aussi des touches du clavier (macro). */
  clavier: boolean;
  /** Explication écrite par l'auteur du profil, telle quelle. */
  note: string | null;
}

export interface ProfilGremlin {
  version: string | null;
  modes: { nom: string; parent: string | null }[];
  /** Mode de départ : toujours l'un de `modes`, ou null si le profil n'en a aucun. */
  demarrage: string | null;
  entrees: EntreeGremlin[];
}

const props = (n: Noeud): Record<string, string> =>
  Object.fromEntries(enfants(n, 'property').map((p) => [enfant(p, 'name')?.texte ?? '', enfant(p, 'value')?.texte ?? '']));

const GENRES = { button: 'bouton', axis: 'axe', hat: 'chapeau' } as const;
const DIRECTIONS: Record<string, Direction> = { North: 'haut', South: 'bas', West: 'gauche', East: 'droite', Center: 'centre' };

/** Côté d'un stick d'après son nom Windows (« Sol-R [L] Flightstick »). */
export function coteDuNom(nom: string): Cote | null {
  if (/\[L\]|\bleft\b|\bgauche\b/i.test(nom)) return 'G';
  if (/\[R\]|\bright\b|\bdroite?\b/i.test(nom)) return 'D';
  return null;
}

export function lireGremlin(xml: string): ProfilGremlin {
  const racine = analyser(xml);
  if (racine.nom !== 'profile') throw new Error('Ce fichier n\'est pas un profil Joystick Gremlin');
  const biblio = new Map(enfants(enfant(racine, 'library'), 'action').map((a) => [a.attrs.id, a]));
  const noms = new Map(enfants(enfant(racine, 'devices'), 'device').map((d) => [enfant(d, 'device-id')?.texte ?? '', enfant(d, 'device-name')?.texte ?? '']));

  type Collecte = Pick<EntreeGremlin, 'vjoy' | 'modes' | 'souris' | 'clavier' | 'note'>;
  /** Déroule une action et ce qu'elle contient. `vus` coupe les boucles d'un profil abîmé. */
  function derouler(id: string, c: Collecte, appui: AppuiGremlin, extra: Partial<SortieVjoy>, vus: Set<string>) {
    const a = biblio.get(id);
    if (!a || vus.has(id)) return;
    vus.add(id);
    const p = props(a);
    const ids = (n: Noeud | undefined) => enfants(n, 'action-id').map((x) => x.texte);
    switch (a.attrs.type) {
      case 'root':
        for (const e of ids(enfant(a, 'actions'))) derouler(e, c, appui, extra, vus);
        break;
      case 'tempo':
        for (const e of ids(enfant(a, 'short-actions'))) derouler(e, c, 'court', extra, vus);
        for (const e of ids(enfant(a, 'long-actions'))) derouler(e, c, 'long', extra, vus);
        break;
      case 'hat-buttons':
        for (const [balise, direction] of Object.entries(DIRECTIONS))
          for (const e of ids(enfant(a, balise))) derouler(e, c, appui, { ...extra, direction }, vus);
        break;
      case 'map-to-vjoy': {
        const genre = GENRES[p['vjoy-input-type'] as keyof typeof GENRES];
        if (genre) c.vjoy.push({ vjoy: Number(p['vjoy-device-id']), genre, numero: Number(p['vjoy-input-id']), appui, ...extra });
        break;
      }
      case 'macro':
        for (const m of enfants(a, 'macro-action')) {
          const q = props(m);
          if (m.attrs.type === 'key') c.clavier = true;
          // Une macro appuie puis relâche : on ne garde que l'appui.
          if (m.attrs.type === 'vjoy' && q['input-type'] === 'button' && q.value === 'True')
            c.vjoy.push({ vjoy: Number(q['vjoy-id']), genre: 'bouton', numero: Number(q['input-id']), appui, macro: true, ...extra });
        }
        break;
      case 'change-mode':
        c.modes.push({ cible: props(enfant(a, 'target-mode') ?? a).name ?? null, temporaire: p['change-type'] === 'Temporary', appui });
        break;
      case 'map-to-mouse':
        c.souris = true;
        break;
      case 'description':
        if (p.description) c.note = p.description;
        break;
    }
  }

  const entrees: EntreeGremlin[] = [];
  for (const i of enfants(enfant(racine, 'inputs'), 'input')) {
    const genre = GENRES[(enfant(i, 'input-type')?.texte ?? '') as keyof typeof GENRES];
    if (!genre) continue;
    const peripherique = noms.get(enfant(i, 'device-id')?.texte ?? '') ?? '';
    const e: EntreeGremlin = {
      cote: coteDuNom(peripherique), peripherique, genre,
      numero: Number(enfant(i, 'input-id')?.texte), mode: enfant(i, 'mode')?.texte ?? '',
      vjoy: [], modes: [], souris: false, clavier: false, note: null,
    };
    for (const conf of enfants(i, 'action-configuration')) {
      const bv = enfant(conf, 'virtual-button');
      const extra: Partial<SortieVjoy> = {};
      if (genre === 'axe' && bv) extra.butee = Number(enfant(bv, 'lower-limit')?.texte) < 0 ? -1 : 1;
      derouler(enfant(conf, 'root-action')?.texte ?? '', e, 'direct', extra, new Set());
    }
    entrees.push(e);
  }
  const modes = enfants(enfant(racine, 'modes'), 'mode').map((m) => ({ nom: m.texte, parent: m.attrs.parent ?? null }));
  // Par défaut, Joystick Gremlin écrit « Use Heuristic », qui n'est pas un mode : on prend alors le premier mode de base.
  const ecrit = enfant(enfant(racine, 'settings'), 'startup-mode')?.texte;
  const demarrage = (modes.find((m) => m.nom === ecrit) ?? modes.find((m) => !m.parent) ?? modes[0])?.nom ?? null;
  return { version: racine.attrs.version ?? null, modes, demarrage, entrees };
}

/** L'entrée telle qu'elle joue dans un mode : celle du mode, sinon celle du mode parent. */
export function entreeDansMode(p: ProfilGremlin, cote: Cote, genre: EntreeGremlin['genre'], numero: number, mode: string): EntreeGremlin | null {
  let m: string | null = mode;
  for (let garde = 0; m && garde < 8; garde++) {
    const e = p.entrees.find((x) => x.cote === cote && x.genre === genre && x.numero === numero && x.mode === m);
    if (e) return e;
    m = p.modes.find((x) => x.nom === m)?.parent ?? null;
  }
  return null;
}
