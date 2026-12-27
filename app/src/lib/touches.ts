// Où le joueur a posé une action du jeu : sa commande sur les sticks, sinon sa touche du clavier.
// Sert aux actions que le jeu n'ouvre pas aux apps (priorités d'énergie, leurres) : l'app ne peut
// pas les envoyer, elle dit donc sur quoi appuyer. Fonctions pures.
import { controle, decouper, estVide, lireEntree, nomSource, partie, type ActionJeu, type Liaison, type Montage, type Source } from '@copilote/commandes';

export interface Touche {
  /** Ce qu'il faut tenir en même temps : « Modificateur » (couche Joystick Gremlin), « Alt gauche ». */
  tenu: string | null;
  /** La touche ou le bouton lui-même : « Chapeau droit ↓ », « F6 ». */
  place: string;
  /** Pour une étiquette : « Chapeau droit ↓ », « Alt gauche + F6 ». */
  court: string;
  /** Pour l'infobulle : « Stick droit · Chapeau droit vers le bas ». */
  long: string;
}

export interface Reperes {
  liaisons: Liaison[];
  montage: Montage;
  /** Les sticks du joueur sont des SOL-R 2 : leurs boutons ont un nom et une place connus. */
  solr2: boolean;
  actions: ActionJeu[];
}

const MODIFICATEURS: Record<string, string> = {
  lalt: 'Alt gauche', ralt: 'Alt droite', lctrl: 'Ctrl gauche', rctrl: 'Ctrl droite', lshift: 'Maj gauche', rshift: 'Maj droite',
};
/** « f6+lalt » → « Alt gauche + F6 » : ce qu'on tient d'abord, puis la touche. */
export function nomClavier(touche: string): string {
  const t = touche.split('+').map((x) => x.trim()).filter(Boolean);
  return [...t.filter((x) => MODIFICATEURS[x]), ...t.filter((x) => !MODIFICATEURS[x])].map((x) => MODIFICATEURS[x] ?? (x.length <= 3 ? x.toUpperCase() : x)).join(' + ');
}

/** La commande à tenir pour passer dans cette couche du profil Joystick Gremlin, s'il y en a une. */
function tenir(montage: Montage, couche: string): string | null {
  for (const [cle, f] of montage.fonctions)
    if (f.modes.some((m) => m.temporaire && m.cible === couche)) return controle(cle.split('/')[1])?.nom ?? null;
  return null;
}

/** Une commande des sticks, avec ce qu'il faut tenir pour la couche où elle sert. */
export function deSource(s: Source, montage: Montage): Touche {
  const c = controle(s.controle);
  const place = `${c?.nom ?? s.controle}${c && c.parties.length > 1 ? ` ${partie(c, s.partie)?.glyphe ?? ''}` : ''}`;
  if (s.mode === montage.modes[0]?.id) return { tenu: null, place, court: place, long: nomSource(s) };
  const tenu = tenir(montage, s.mode);
  const couche = montage.modes.find((m) => m.id === s.mode)?.nom ?? s.mode;
  return { tenu: couche, place, court: `${couche} + ${place}`, long: `${nomSource(s)}, ${tenu ? `« ${tenu} » tenu` : `couche ${couche}`}` };
}

/** null : le joueur n'a posé cette action nulle part. */
export function toucheDe(carte: string, action: string, r: Reperes): Touche | null {
  const siennes = r.liaisons.filter((l) => l.carte === carte && l.action === action);
  const posees = siennes.filter((l) => !estVide(l.entree));
  if (r.solr2)
    for (const l of posees) {
      const s = r.montage.sources.get(l.entree)?.[0];
      if (!s) continue;
      return deSource(s, r.montage);
    }
  const clavier = posees.find((l) => l.entree.startsWith('kb'));
  if (clavier) return deClavier(decouper(clavier.entree)!.touche);
  if (posees.length) { const nom = lireEntree(posees[0].entree); return { tenu: null, place: nom, court: nom, long: nom }; }
  // La touche d'origine du jeu tient tant que le joueur n'a pas vidé ou changé celle du clavier.
  const origine = siennes.some((l) => l.entree.startsWith('kb')) ? null : r.actions.find((a) => a.carte === carte && a.id === action)?.clavier;
  return origine ? deClavier(origine) : null;
}
function deClavier(touche: string): Touche {
  const court = nomClavier(touche);
  const parts = court.split(' + ');
  const place = parts.pop()!;
  return { tenu: parts.join(' + ') || null, place, court, long: `Clavier : ${court}` };
}

/** Ce qu'il faut tenir pour « moins », quand c'est la seule différence avec « plus » dans tous les
 *  groupes : l'écran n'écrit alors la commande qu'une fois par ligne. null sinon. */
export function tenuCommun(paires: { plus: Touche | null; moins: Touche | null }[]): string | null {
  const tenu = paires[0]?.moins?.tenu ?? null;
  return tenu && paires.every(({ plus, moins }) => plus && moins && !plus.tenu && moins.tenu === tenu && moins.place === plus.place) ? tenu : null;
}
