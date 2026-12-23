// Fichiers de commandes de Star Citizen : `actionmaps.xml` (ce que le jeu applique) et les profils
// exportés `controls/mappings/layout_*.xml` (ce que le joueur charge dans le menu du jeu).
import { analyser, ecrire, enfant, enfants, type Noeud } from './xml';

export interface Liaison {
  carte: string;
  action: string;
  /** ex. `js2_button56`, `kb1_lshift+u`. Sans touche après le `_` : commande retirée par le joueur. */
  entree: string;
  /** Façon d'appuyer forcée par le joueur (`double_tap`, `press`…) ; sinon celle de l'action. */
  activation?: string;
  multiTap?: number;
}

export interface OptionsStick {
  instance: number;
  produit: string | null;
  /** Inversions écrites dans le fichier. Un axe absent garde le réglage d'origine du jeu, qui peut être inversé. */
  inversions: Record<string, boolean>;
}

export interface FichierCommandes {
  /** `actionmaps` : le fichier du jeu ; `profil` : un profil exporté. */
  format: 'actionmaps' | 'profil';
  nom: string | null;
  liaisons: Liaison[];
  sticks: OptionsStick[];
  racine: Noeud;
}

/** « js2_button56 » → { p: 'js', instance: 2, touche: 'button56' } ; touche vide = retirée. */
export function decouper(entree: string): { p: string; instance: number; touche: string } | null {
  const m = /^([a-z]+)(\d+)_(.*)$/.exec(entree.trim());
  return m ? { p: m[1], instance: Number(m[2]), touche: m[3].trim() } : null;
}
export const estVide = (entree: string) => !decouper(entree)?.touche;
export const cle = (l: { carte: string; action: string }) => `${l.carte}/${l.action}`;

/** Le nœud qui porte les cartes : `ActionProfiles` dans actionmaps.xml, la racine dans un profil. */
function corps(racine: Noeud): Noeud {
  return enfant(racine, 'ActionProfiles') ?? racine;
}

export function lireCommandes(xml: string): FichierCommandes {
  const racine = analyser(xml);
  if (racine.nom !== 'ActionMaps') throw new Error('Ce fichier n\'est pas un fichier de commandes de Star Citizen');
  const c = corps(racine);
  const liaisons: Liaison[] = [];
  for (const carte of enfants(c, 'actionmap'))
    for (const action of enfants(carte, 'action'))
      for (const r of enfants(action, 'rebind')) {
        const l: Liaison = { carte: carte.attrs.name ?? '', action: action.attrs.name ?? '', entree: (r.attrs.input ?? '').trim() };
        if (r.attrs.activationMode) l.activation = r.attrs.activationMode;
        if (r.attrs.multiTap) l.multiTap = Number(r.attrs.multiTap);
        liaisons.push(l);
      }
  const sticks = enfants(c, 'options').filter((o) => o.attrs.type === 'joystick').map((o) => ({
    instance: Number(o.attrs.instance), produit: o.attrs.Product?.trim() || null,
    inversions: Object.fromEntries(o.enfants.filter((e) => e.attrs.invert !== undefined).map((e) => [e.nom, e.attrs.invert === '1'])),
  }));
  return { format: c === racine ? 'profil' : 'actionmaps', nom: c.attrs.profileName ?? null, liaisons, sticks, racine };
}

/**
 * Range les profils exportés sous un nom unique : celui écrit dans le fichier, sinon le nom du fichier.
 * Deux fichiers peuvent porter le même nom (copie) : le premier de la liste, le plus récent, l'emporte.
 */
export function nommerProfils(lus: { fichier: string; profil: FichierCommandes }[]): (FichierCommandes & { nom: string })[] {
  const parNom = new Map<string, FichierCommandes & { nom: string }>();
  for (const { fichier, profil } of lus) {
    const nom = profil.nom?.trim() || fichier;
    if (!parNom.has(nom)) parNom.set(nom, { ...profil, nom });
  }
  return [...parNom.values()];
}

export type Modification =
  /** Pose l'action sur cette entrée ; elle quitte son ancienne entrée du même genre de périphérique. */
  | { type: 'lier'; carte: string; action: string; entree: string; activation?: string; multiTap?: number }
  /** Retire l'action du joystick (ou du périphérique `p`) : le jeu garde la ligne, vide. */
  | { type: 'retirer'; carte: string; action: string; p?: string }
  /** Supprime toutes les lignes de l'action : elle retrouve son réglage par défaut (ou disparaît si le jeu ne la connaît plus). */
  | { type: 'oublier'; carte: string; action: string };

/** Le périphérique que touche une modification (`js`, `kb`, `mo`, `gp`) ; null = tous. */
function peripheriqueDe(m: Modification): string | null {
  if (m.type === 'oublier') return null;
  return m.type === 'lier' ? decouper(m.entree)?.p ?? 'js' : m.p ?? 'js';
}

/** Ajoute des modifications à celles en attente : une seule par action et par périphérique, la dernière gagne. */
export function ajouterModifications(attente: Modification[], ajouts: Modification[]): Modification[] {
  const remplace = (y: Modification, x: Modification) => {
    const [a, b] = [peripheriqueDe(x), peripheriqueDe(y)];
    return cle(x) === cle(y) && (a === null || b === null || a === b);
  };
  return ajouts.reduce((l, y) => [...l.filter((x) => !remplace(y, x)), y], attente);
}

/** Applique des modifications à une liste de liaisons (aperçu avant écriture). */
export function modifier(liaisons: Liaison[], modifs: Modification[]): Liaison[] {
  let l = liaisons.map((x) => ({ ...x }));
  for (const m of modifs) {
    if (m.type === 'oublier') { l = l.filter((x) => x.carte !== m.carte || x.action !== m.action); continue; }
    const p = peripheriqueDe(m);
    const memeAction = (x: Liaison) => x.carte === m.carte && x.action === m.action && decouper(x.entree)?.p === p;
    const ancienne = l.find(memeAction);
    const nouvelle: Liaison = m.type === 'lier'
      ? { carte: m.carte, action: m.action, entree: m.entree, ...(m.activation ? { activation: m.activation } : {}), ...(m.multiTap ? { multiTap: m.multiTap } : {}) }
      : { carte: m.carte, action: m.action, entree: `${p}${decouper(ancienne?.entree ?? '')?.instance ?? 1}_` };
    if (ancienne) l = l.map((x) => (x === ancienne ? nouvelle : x)).filter((x) => x === nouvelle || !memeAction(x));
    else l.push(nouvelle);
  }
  return l;
}

/** En-tête d'un profil exporté par le jeu, tel qu'il l'écrit en 5.0 (lu dans un export du jeu). */
function entete(nom: string, modele: Noeud | undefined, sticks: number[]): Noeud {
  const n = (nom: string, attrs: Record<string, string> = {}, enfants: Noeud[] = []): Noeud => ({ nom, attrs, enfants, texte: '' });
  const categories = enfant(modele, 'categories') ?? n('categories');
  return n('CustomisationUIHeader', { label: nom, description: '', image: '' }, [
    n('devices', {}, [n('keyboard', { instance: '1' }), n('mouse', { instance: '1' }), ...sticks.map((i) => n('joystick', { instance: String(i) }))]),
    categories,
  ]);
}

/**
 * Fabrique un profil à charger dans le jeu : le fichier de départ, plus les modifications.
 * `modele` : un profil exporté par le jeu, dont on reprend la liste des catégories.
 * Le fichier de départ n'est pas changé.
 */
export function fabriquerProfil(depart: FichierCommandes, modifs: Modification[], nom: string, modele?: FichierCommandes): string {
  if (!/^[A-Za-z0-9_-]{1,40}$/.test(nom)) throw new Error('Nom de profil : lettres, chiffres, tiret et tiret bas seulement');
  const c = corps(depart.racine);
  const finales = modifier(depart.liaisons, modifs);
  // Les cartes dans l'ordre du fichier de départ, puis celles que les modifications ajoutent.
  const ordre = [...new Set([...enfants(c, 'actionmap').map((m) => m.attrs.name ?? ''), ...finales.map((l) => l.carte)])];
  const cartes: Noeud[] = ordre.map((carte) => {
    const parAction = new Map<string, Liaison[]>();
    for (const l of finales) if (l.carte === carte) parAction.set(l.action, [...(parAction.get(l.action) ?? []), l]);
    return {
      nom: 'actionmap', attrs: { name: carte }, texte: '',
      enfants: [...parAction].map(([action, ls]) => ({
        nom: 'action', attrs: { name: action }, texte: '',
        enfants: ls.map((l) => ({
          nom: 'rebind', texte: '', enfants: [],
          attrs: { input: estVide(l.entree) ? l.entree.trim() + ' ' : l.entree, ...(l.activation ? { activationMode: l.activation } : {}), ...(l.multiTap ? { multiTap: String(l.multiTap) } : {}) },
        })),
      })),
    };
  }).filter((m) => m.enfants.length);
  const sticks = depart.sticks.filter((s) => s.produit).map((s) => s.instance);
  const reste = c.enfants.filter((e) => e.nom !== 'actionmap' && e.nom !== 'CustomisationUIHeader'
    // Un profil ne liste que les périphériques branchés.
    && !(e.nom === 'options' && !e.attrs.Product));
  const racine: Noeud = {
    nom: 'ActionMaps', texte: '',
    attrs: { version: c.attrs.version ?? '1', optionsVersion: c.attrs.optionsVersion ?? '2', rebindVersion: c.attrs.rebindVersion ?? '2', profileName: nom },
    enfants: [entete(nom, enfant(modele?.racine, 'CustomisationUIHeader'), sticks.length ? sticks : [1, 2]), ...reste, ...cartes],
  };
  return ecrire(racine);
}
