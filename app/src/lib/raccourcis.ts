// Les raccourcis clavier qui marchent pendant le jeu : la liste, le nom des touches, et ce qu'une
// touche doit respecter pour en faire un. Fonctions pures ; l'effet est dans raccourcis.svelte.ts.
import { decouper, estVide, type ActionJeu, type Liaison } from '@copilote/commandes';

export interface Raccourci { id: string; nom: string; aide: string; origine: string }

/** Touches d'origine : aucune commande du jeu n'utilise Inser, Suppr ni Pause en 5.0 (vérifié par un test sur commandes.json). */
export const RACCOURCIS_JEU: Raccourci[] = [
  { id: 'copilote', nom: 'Copilote devant le jeu', aide: 'Un second appui te rend au jeu.', origine: 'Alt+Insert' },
  { id: 'hud', nom: 'HUD sur le jeu', aide: 'L\'affiche ou le masque, sans quitter le jeu.', origine: 'Alt+Delete' },
  { id: 'recherche', nom: 'Recherche', aide: 'Ouvre le Copilote, prêt à taper.', origine: 'Alt+Pause' },
  { id: 'carte', nom: 'Carte', aide: 'Ouvre le Copilote sur la Carte.', origine: '' },
  { id: 'souci', nom: 'Noter un souci', aide: 'Garde les dernières minutes, sans quitter le jeu. Tu racontes après, dans Paramètres › Un souci.', origine: 'Alt+ScrollLock' },
];

export const toucheRaccourci = (id: string, changes: Record<string, string>) =>
  changes[id] ?? RACCOURCIS_JEU.find((r) => r.id === id)?.origine ?? '';

/** Ceux qui ont une touche, à remettre à Windows. */
export const raccourcisPoses = (changes: Record<string, string>) =>
  RACCOURCIS_JEU.map(({ id }) => ({ id, touche: toucheRaccourci(id, changes) })).filter((r) => r.touche);

const NOMS: Record<string, string> = {
  Shift: 'Maj', Insert: 'Inser', Delete: 'Suppr', ScrollLock: 'Arrêt défil', Home: 'Début', End: 'Fin', PageUp: 'Page préc.', PageDown: 'Page suiv.',
  ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Space: 'Espace', Backspace: 'Retour arrière',
  NumpadAdd: 'Pavé +', NumpadSubtract: 'Pavé −', NumpadMultiply: 'Pavé ×', NumpadDivide: 'Pavé ÷', NumpadDecimal: 'Pavé .', NumpadEnter: 'Pavé Entrée',
};
/** « Alt+Insert » → « Alt + Inser ». */
export const nomRaccourci = (touche: string) => touche.split('+').map((t) => NOMS[t] ?? t.replace(/^Numpad(\d)$/, 'Pavé $1')).join(' + ');

type Appui = Pick<KeyboardEvent, 'key' | 'code' | 'altKey' | 'ctrlKey' | 'shiftKey' | 'metaKey'>;
export type Lecture = { touche: string } | { refus: string } | null;

const SEULES = /^(F\d+|Insert|Pause|ScrollLock)$/;
const AUTRES = /^(Delete|Home|End|PageUp|PageDown|Arrow(Up|Down|Left|Right)|Space|Backspace|Numpad(\d|Add|Subtract|Multiply|Divide|Decimal|Enter))$/;

/** Ce que le joueur vient de presser. null : seulement Alt, Ctrl ou Maj, on attend la suite. */
export function lireAppui(e: Appui): Lecture {
  if (['Alt', 'Control', 'Shift', 'Meta', 'AltGraph', 'CapsLock', 'NumLock'].includes(e.key)) return null;
  if (e.metaKey) return { refus: 'La touche Windows est gardée par Windows.' };
  // Une lettre se lit sur la touche telle qu'elle est gravée (AZERTY compris) : c'est elle que Windows
  // attend. Un chiffre se lit à sa place, car il faut Maj pour l'écrire sur un clavier français.
  const lettre = /^Key[A-Z]$|^Semicolon$|^Comma$/.test(e.code) && /^[a-z]$/i.test(e.key) ? e.key.toUpperCase() : null;
  const chiffre = /^Digit(\d)$/.exec(e.code)?.[1] ?? null;
  const caractere = lettre ?? chiffre;
  const base = caractere ?? (SEULES.test(e.code) || AUTRES.test(e.code) ? e.code : null);
  if (!base) return { refus: 'Cette touche ne peut pas servir de raccourci.' };
  if (caractere && e.ctrlKey && e.altKey) return { refus: 'Ctrl + Alt équivaut à Alt Gr, qui sert à écrire @ ou €.' };
  if (base === 'F12' && !e.altKey && !e.ctrlKey && !e.shiftKey) return { refus: 'F12 seule est gardée par Windows.' };
  if (base === 'F4' && e.altKey) return { refus: 'Alt + F4 ferme les fenêtres.' };
  if (base === 'Delete' && e.ctrlKey && e.altKey) return { refus: 'Ctrl + Alt + Suppr est gardé par Windows.' };
  if (base === 'Space' && e.altKey && !e.ctrlKey && !e.shiftKey) return { refus: 'Alt + Espace est gardé par Windows.' };
  // Le raccourci est pris à tous les programmes : il ne doit pas voler une touche d'écriture ni un copier-coller.
  const libre = e.altKey || (e.ctrlKey && e.shiftKey) || (SEULES.test(base) && !(base === 'Insert' && (e.ctrlKey || e.shiftKey)));
  if (!libre) return { refus: 'Ajoute Alt, ou Ctrl et Maj : sans cela, la touche ne marcherait plus dans tes autres programmes.' };
  return { touche: [e.ctrlKey && 'Ctrl', e.altKey && 'Alt', e.shiftKey && 'Shift', base].filter(Boolean).join('+') };
}

/** Le nom de la touche dans les fichiers du jeu. null pour une touche que le jeu ne sait pas nommer. */
function dansLeJeu(base: string): string | null {
  const speciales: Record<string, string> = {
    PageUp: 'pgup', PageDown: 'pgdn', ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
    NumpadAdd: 'np_add', NumpadSubtract: 'np_subtract', NumpadMultiply: 'np_multiply', NumpadDivide: 'np_divide', NumpadDecimal: 'np_period', NumpadEnter: 'np_enter',
  };
  return speciales[base] ?? (/^Numpad\d$/.test(base) ? `np_${base.slice(6)}` : base.toLowerCase());
}

/**
 * Ce que le jeu fait déjà de cette touche : il la reçoit lui aussi. Compte la touche seule et la même
 * combinaison, d'après les commandes du joueur, sinon celles d'origine. `null` : rien.
 */
export function usageJeu(touche: string, actions: ActionJeu[], liaisons: Liaison[]): string | null {
  const parts = touche.split('+');
  const base = parts.pop()!;
  // Le jeu nomme les lettres par leur place sur un clavier américain : sur un AZERTY, le nom tromperait.
  if (/^[A-Z0-9]$/.test(base)) return 'Le jeu se sert de presque toutes les lettres et des chiffres : il peut réagir aussi.';
  const cherchee = dansLeJeu(base);
  const tenues = parts.map((p) => (p === 'Shift' ? 'shift' : p.toLowerCase())).sort().join();
  const meme = (entree: string) => {
    const t = entree.toLowerCase().split('+');
    if (!t.includes(cherchee!)) return false;
    const autres = t.filter((x) => x !== cherchee).map((x) => x.replace(/^[lr](?=alt|ctrl|shift)/, '')).sort().join();
    return autres === '' || autres === tenues;
  };
  const noms = new Set<string>();
  for (const a of actions) {
    const siennes = liaisons.filter((l) => l.carte === a.carte && l.action === a.id && l.entree.startsWith('kb'));
    const touches = siennes.length ? siennes.filter((l) => !estVide(l.entree)).map((l) => decouper(l.entree)!.touche) : a.clavier ? [a.clavier] : [];
    if (touches.some(meme)) noms.add(a.nom_fr ?? a.nom_en ?? a.id);
  }
  if (!noms.size) return null;
  const [premier] = noms;
  return `Le jeu s'en sert aussi : ${premier}${noms.size > 1 ? `, et ${noms.size - 1} autre${noms.size > 2 ? 's' : ''}` : ''}.`;
}
