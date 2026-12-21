// Commandes du jeu : libellés (paquet de données du patch) et lecture des entrées.
import paquetBrut from '../../../donnees/patchs/5.0.0/commandes.json';

export interface ActionJeu { carte: string; id: string; nom_fr: string | null; nom_en: string; aide_en: string | null; clavier: string | null; souris: string | null }
export interface CarteJeu { id: string; nom_fr: string | null; nom_en: string | null }
export const paquetCommandes = paquetBrut as unknown as { version_jeu: string; cartes: CarteJeu[]; actions: ActionJeu[] };

const cartes = new Map(paquetCommandes.cartes.map((c) => [c.id, c]));
export const nomCarte = (id: string) => { const c = cartes.get(id); return (c?.nom_fr ?? c?.nom_en ?? id).replace(/\u00a0/g, ' '); };
export const nomAction = (a: ActionJeu) => (a.nom_fr ?? a.nom_en).replace(/\u00a0/g, ' ');

/** Entrée retirée par le joueur : « js2_ » sans touche. */
export const estVide = (entree: string) => /_$/.test(entree.trim()) || entree.trim() === '';

const PERIPH: Record<string, string> = { js: 'Joystick', kb: 'Clavier', mo: 'Souris', gp: 'Manette' };

/** « js2_button56 » → « Joystick 2 · bouton 56 ». */
export function lireEntree(entree: string): string {
  const m = /^([a-z]+)(\d+)_(.*)$/.exec(entree.trim());
  if (!m) return entree;
  const [, p, n, reste] = m;
  if (!reste) return 'aucune';
  const touche = reste
    .replace(/^button(\d+)$/, 'bouton $1')
    .replace(/^hat(\d+)_(up|down|left|right)$/, (_, h, d) => `chapeau ${h} ${({ up: 'haut', down: 'bas', left: 'gauche', right: 'droite' } as Record<string, string>)[d]}`)
    .replace(/^(rot)?([xyz])$/, (_, r, a) => `axe ${r ? 'rot ' : ''}${a.toUpperCase()}`)
    .replace(/^slider(\d)$/, 'curseur $1')
    .replace(/^mouse(\d)$/, 'bouton $1');
  return `${PERIPH[p] ?? p} ${p === 'js' ? n + ' ' : ''}· ${touche}`;
}

const sansAccent = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Cherche par nom (FR ou EN), identifiant, carte ou touche. */
export function chercher(q: string, liaisons: Map<string, string>, max = 60): ActionJeu[] {
  const mots = sansAccent(q).split(/\s+/).filter(Boolean);
  if (!mots.length) return [];
  return paquetCommandes.actions
    .filter((a) => {
      const texte = sansAccent([a.nom_fr, a.nom_en, a.id, nomCarte(a.carte), liaisons.get(`${a.carte}/${a.id}`) ?? '', lireEntree(liaisons.get(`${a.carte}/${a.id}`) ?? '')].join(' '));
      return mots.every((m) => texte.includes(m));
    })
    .slice(0, max);
}
