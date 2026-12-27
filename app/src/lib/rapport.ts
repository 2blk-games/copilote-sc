// Le texte du rapport de souci (ADR 0039). Sans effet : tout se teste. Ce qui désigne quelqu'un est retiré
// ensuite par le moteur (app/src-tauri/src/souci.rs), avant tout affichage.
import type { Materiel } from '@copilote/graphismes';
import type { Fait, Sorte } from './boite-noire';

/** Un moment gardé par la touche ou le bouton, à raconter plus tard. */
export interface Moment { id: string; le: number; ecran: string; faits: Fait[] }

export interface ContexteSouci {
  jeu: string | null;
  dossierJeu: boolean;
  journal: boolean;
  starbreaker: boolean;
  vueWeb: string | null;
  messages: { le: number; texte: string }[];
  panne: { le: number; version: string; texte: string } | null;
}

export interface Matiere {
  recit: string;
  moment: Moment;
  prepareLe: number;
  version: string;
  systeme: string;
  fenetre: string;
  /** L'état des liens, déjà dit en mots. */
  liens: [string, string][];
  contexte: ContexteSouci | null;
  materiel: Materiel | null;
  reglages: [string, string][];
}

export type Partie = 'pc' | 'reglages' | 'minutes' | 'moteur';
export const PARTIES: { id: Partie; nom: string; aide: string }[] = [
  { id: 'minutes', nom: 'Les dernières minutes du Copilote', aide: 'Écrans ouverts, erreurs, liens perdus.' },
  { id: 'moteur', nom: 'Les messages du moteur', aide: 'Ce que l\'app n\'a pas réussi à faire, et sa dernière panne.' },
  { id: 'reglages', nom: 'Tes réglages', aide: 'Fonctions, affichage, touches et voix.' },
  { id: 'pc', nom: 'Ton PC', aide: 'Windows, processeur, carte graphique, écran.' },
];

const NOMS: Record<Sorte, string> = { ecran: 'Écran', lien: 'Lien', reglage: 'Réglage', souci: 'Souci', avis: 'Avis', erreur: 'Erreur' };
const heure = (t: number) => new Date(t).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
const jour = (t: number) => new Date(t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
const ouiNon = (x: boolean) => (x ? 'oui' : 'non');

export function rediger(m: Matiere, parties: Partie[]): string {
  const avec = (p: Partie) => parties.includes(p);
  const blocs: string[] = [];
  const bloc = (titre: string, lignes: (string | false | null | undefined)[]) => {
    const l = lignes.filter((x): x is string => typeof x === 'string' && x !== '');
    if (l.length) blocs.push(`${titre}\n${'-'.repeat(titre.length)}\n${l.join('\n')}`);
  };
  const c = m.contexte;
  bloc('Ce qui s\'est passé', [m.recit.trim() || '(pas encore raconté)']);
  bloc('Quand et où', [`Le ${jour(m.moment.le)} à ${heure(m.moment.le)}`, `Écran : ${m.moment.ecran}`]);
  bloc('Version', [
    `Copilote SC ${m.version}`,
    `Star Citizen ${c?.jeu ?? 'pas trouvé'}`,
    avec('pc') && m.systeme, avec('pc') && c?.vueWeb && `WebView2 ${c.vueWeb}`, `Fenêtre ${m.fenetre}`,
  ]);
  bloc('État du Copilote', [
    ...m.liens.map(([nom, v]) => `${nom} : ${v}`),
    c && `Dossier du jeu trouvé : ${ouiNon(c.dossierJeu)}`, c && `Journal du Copilote ouvert : ${ouiNon(c.journal)}`, c && `StarBreaker prêt : ${ouiNon(c.starbreaker)}`,
  ]);
  if (avec('minutes')) bloc('Les dernières minutes', m.moment.faits.length
    ? m.moment.faits.map((f) => `${heure(f.t)}  ${NOMS[f.sorte].padEnd(8)} ${f.texte}${f.fois ? ` (${f.fois} fois)` : ''}`)
    : ['Rien à signaler.']);
  if (avec('moteur') && c) bloc('Messages du moteur', [
    ...c.messages.map((x) => `${heure(x.le)}  ${x.texte}`),
    c.panne && `Panne du ${jour(c.panne.le)} à ${heure(c.panne.le)}, version ${c.panne.version} : ${c.panne.texte}`,
    !c.messages.length && !c.panne && 'Aucun.',
  ]);
  if (avec('reglages')) bloc('Réglages', m.reglages.map(([nom, v]) => `${nom} : ${v}`));
  const pc = m.materiel;
  if (avec('pc') && pc) bloc('PC', [
    pc.processeur && `Processeur : ${pc.processeur}`,
    !!pc.memoireMo && `Mémoire : ${Math.round(pc.memoireMo / 1024)} Go`,
    pc.carte && `Carte graphique : ${pc.carte}${pc.pilote ? `, pilote ${pc.pilote}` : ''}`,
    !!pc.largeur && !!pc.hauteur && `Jeu en ${pc.largeur} × ${pc.hauteur}${pc.hz ? ` à ${Math.round(pc.hz)} Hz` : ''}`,
  ]);
  return `Copilote SC, rapport de souci\nPréparé le ${jour(m.prepareLe)} à ${heure(m.prepareLe)}. Aucun relevé du jeu, aucun mot de passe.\n\n${blocs.join('\n\n')}\n`;
}

/** Windows dit 10 partout sauf ici : à partir de 13, c'est Windows 11 (documentation de Microsoft Edge). */
export function nomWindows(plateforme: string, versionPlateforme: string): string {
  const n = Number.parseInt(versionPlateforme, 10);
  if (plateforme !== 'Windows' || !Number.isFinite(n) || n <= 0) return plateforme;
  return n >= 13 ? 'Windows 11' : 'Windows 10';
}

/** La page de GitHub, prête à remplir. Elle est publique : rien d'autre que la version n'y est mis d'avance. */
export function adresseSignalement(version: string, recit: string): string {
  const titre = recit.trim().split('\n')[0].slice(0, 90);
  const corps = `Ce qui s'est passé :\n${recit.trim()}\n\nCopilote SC ${version}\n\n(Glisse ici le fichier du rapport.)`;
  return `https://github.com/2blk-games/copilote-sc/issues/new?${new URLSearchParams({ title: titre, body: corps.slice(0, 3000) })}`;
}
