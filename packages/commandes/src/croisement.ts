// Le croisement : de la commande physique (stick, bouton, couche) à l'action du jeu, et retour.
// Joystick Gremlin dit ce que chaque bouton envoie au jeu ; le fichier du jeu dit ce qu'il en fait.
import { decouper, estVide, type Liaison } from './actionmaps';
import { entreeDansMode, type AppuiGremlin, type Cote, type EntreeGremlin, type ProfilGremlin } from './gremlin';
import { AXES_JEU, SOLR2, type Controle, type Partie } from './solr2';

export interface ActionJeu { carte: string; id: string; nom_fr: string | null; nom_en: string; aide_en: string | null; clavier: string | null; souris: string | null; joystick?: string | null; activation?: string | null }
export interface CarteJeu { id: string; nom_fr: string | null; nom_en: string | null }
export interface PaquetCommandes {
  version_jeu: string;
  activations?: Record<string, { multi: number; delai_s: number }>;
  cartes: CarteJeu[];
  actions: ActionJeu[];
  /** Actions sans libellé (non réglables dans le menu du jeu) : [carte, id]. */
  internes?: [string, string][];
  /** Axes de joystick que le jeu inverse d'origine (`optiontree` joystick de defaultProfile.xml). */
  inversions_origine?: { axes: string[] };
  /** Cartes que le jeu efface d'actionmaps.xml quand on charge un profil (défaut du jeu). */
  cartes_effacees?: { cartes: string[] };
}

/** Ce qu'une commande physique envoie au jeu. */
export interface Emission { entree: string; appui: AppuiGremlin; macro?: boolean }
/** D'où vient une entrée du jeu. */
export interface Source extends Emission { cote: Cote; controle: string; partie: string; mode: string }
/** Ce que Joystick Gremlin fait d'une commande en dehors du jeu. */
export interface Fonction { modes: EntreeGremlin['modes']; souris: boolean; clavier: boolean; note: string | null }

export interface Montage {
  /** false : pas de profil Joystick Gremlin, les sticks sont lus en direct. */
  gremlin: boolean;
  modes: { id: string; nom: string }[];
  emissions: Map<string, Emission[]>;
  sources: Map<string, Source[]>;
  fonctions: Map<string, Fonction>;
}

export const clePartie = (cote: Cote, controle: string, partie: string, mode: string) => `${cote}/${controle}/${partie}/${mode}`;

const NOMS_MODES: Record<string, string> = { 'SCM Mode': 'Normale', Modifier: 'Modificateur', 'Nav Mode': 'Nav', 'Auxiliary Mode': 'Auxiliaire' };
export const MODE_DIRECT = 'direct';

/** La couche à afficher : la courante si le montage la connaît, sinon celle de départ, sinon la première. */
export function modeAffiche(montage: Montage, courant: string, demarrage?: string | null): string {
  const connu = (id: string | null | undefined) => montage.modes.find((m) => m.id === id)?.id;
  return connu(courant) ?? connu(demarrage) ?? montage.modes[0]?.id ?? MODE_DIRECT;
}

/**
 * Une ligne par entrée du jeu : une macro qui appuie deux fois, ou un appui court et un appui long
 * qui envoient le même bouton, ne posent pas l'action deux fois.
 */
function sansDoublon(emissions: Emission[]): Emission[] {
  const parEntree = new Map<string, Emission>();
  for (const e of emissions) {
    const avant = parEntree.get(e.entree);
    // Court et long confondus : le bouton part quelle que soit la durée de l'appui.
    parEntree.set(e.entree, !avant ? e : { entree: e.entree, appui: avant.appui === e.appui ? e.appui : 'direct', ...(avant.macro && e.macro ? { macro: true } : {}) });
  }
  return [...parEntree.values()];
}

/**
 * Construit le montage des deux sticks. `js` : le numéro de joystick que le jeu donne à chaque
 * stick quand il n'y a pas de Joystick Gremlin (avec lui, le périphérique vJoy n est le joystick n).
 */
export function monter(profil: ProfilGremlin | null, js: Record<Cote, number> = { G: 1, D: 2 }): Montage {
  const m: Montage = { gremlin: !!profil, modes: [], emissions: new Map(), sources: new Map(), fonctions: new Map() };
  // La couche de départ d'abord, puis les couches connues dans l'ordre où l'on s'en sert.
  const rang = (nom: string) => (nom === profil?.demarrage ? -1 : Object.keys(NOMS_MODES).indexOf(nom) + 1 || 99);
  m.modes = profil
    ? profil.modes.map((x) => ({ id: x.nom, nom: NOMS_MODES[x.nom] ?? x.nom })).sort((a, b) => rang(a.id) - rang(b.id))
    : [{ id: MODE_DIRECT, nom: 'Normale' }];
  const nomEntree = (instance: number, genre: string, numero: number) =>
    genre === 'axe' ? `js${instance}_${AXES_JEU[numero - 1] ?? `axis${numero}`}` : `js${instance}_button${numero}`;
  for (const cote of ['G', 'D'] as Cote[])
    for (const c of SOLR2)
      for (const p of c.parties)
        for (const mode of m.modes) {
          const k = clePartie(cote, c.id, p.id, mode.id);
          let em: Emission[] = [];
          if (!profil) {
            if (!p.butee) em = [{ entree: nomEntree(js[cote], p.genre, p.numero), appui: 'direct' }];
          } else {
            const e = entreeDansMode(profil, cote, p.genre, p.numero, mode.id);
            if (e) {
              em = sansDoublon(e.vjoy
                .filter((s) => (p.genre === 'axe' ? (p.butee ? s.butee === p.butee : !s.butee && s.genre === 'axe') : s.genre === 'bouton'))
                .map((s) => ({ entree: nomEntree(s.vjoy, s.genre, s.numero), appui: s.appui, ...(s.macro ? { macro: true } : {}) })));
              if (!p.butee && (e.modes.length || e.souris || e.clavier || e.note))
                m.fonctions.set(k, { modes: e.modes, souris: e.souris, clavier: e.clavier, note: e.note });
            }
          }
          m.emissions.set(k, em);
          for (const x of em) m.sources.set(x.entree, [...(m.sources.get(x.entree) ?? []), { ...x, cote, controle: c.id, partie: p.id, mode: mode.id }]);
        }
  return m;
}

/** Façon d'appuyer attendue par le jeu, en clair. */
export type Facon = 'appui' | 'bref' | 'maintien' | 'double' | 'tenu';
export const NOMS_FACONS: Record<Facon, string> = { appui: 'Appui', bref: 'Appui bref', maintien: 'Maintien', double: 'Double appui', tenu: 'Tant qu\'appuyé' };

export function faconDe(l: Liaison, action: ActionJeu | undefined, paquet: PaquetCommandes): Facon {
  if (l.multiTap && l.multiTap >= 2) return 'double';
  const nom = l.activation ?? action?.activation ?? '';
  const def = paquet.activations?.[nom];
  if (def?.multi === 2 || /double/.test(nom)) return 'double';
  if ((def?.delai_s ?? 0) > 0 || /^delayed/.test(nom)) return 'maintien';
  if (/^hold/.test(nom)) return 'tenu';
  if (/^tap/.test(nom)) return 'bref';
  return 'appui';
}

/** Une action du jeu posée sur une commande physique. */
export interface Affectation { liaison: Liaison; action: ActionJeu | undefined; facon: Facon; appui: AppuiGremlin; macro?: boolean }

export interface Tableau {
  /** Par commande physique et couche (voir `clePartie`). */
  parPartie: Map<string, Affectation[]>;
  /** Liaisons joystick qu'aucune commande physique n'envoie. */
  orphelines: Liaison[];
  /** Liaisons clavier, souris, manette : hors schéma. */
  autres: Liaison[];
}

export function indexActions(paquet: PaquetCommandes): Map<string, ActionJeu> {
  return new Map(paquet.actions.map((a) => [`${a.carte}/${a.id}`, a]));
}

export function croiser(montage: Montage, liaisons: Liaison[], paquet: PaquetCommandes): Tableau {
  const actions = indexActions(paquet);
  const t: Tableau = { parPartie: new Map(), orphelines: [], autres: [] };
  for (const l of liaisons) {
    if (estVide(l.entree)) continue;
    if (decouper(l.entree)?.p !== 'js') { t.autres.push(l); continue; }
    const sources = montage.sources.get(l.entree);
    if (!sources?.length) { t.orphelines.push(l); continue; }
    const action = actions.get(`${l.carte}/${l.action}`);
    const facon = faconDe(l, action, paquet);
    for (const s of sources) {
      const k = clePartie(s.cote, s.controle, s.partie, s.mode);
      t.parPartie.set(k, [...(t.parPartie.get(k) ?? []), { liaison: l, action, facon, appui: s.appui, ...(s.macro ? { macro: true } : {}) }]);
    }
  }
  return t;
}

export const controle = (id: string): Controle | undefined => SOLR2.find((c) => c.id === id);
export const partie = (c: Controle | undefined, id: string): Partie | undefined => c?.parties.find((p) => p.id === id);

/** « Stick gauche · Chapeau gauche vers le haut » */
export function nomSource(s: { cote: Cote; controle: string; partie: string }): string {
  const c = controle(s.controle);
  const p = partie(c, s.partie);
  const seul = c && c.parties.length === 1;
  return `Stick ${s.cote === 'G' ? 'gauche' : 'droit'} · ${c?.nom ?? s.controle}${seul || !p ? '' : ` ${p.nom}`}`;
}
