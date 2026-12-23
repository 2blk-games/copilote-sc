// Les événements du journal, dits en français : le nom de chaque genre, sa couleur et son détail utile.
// Partagé par la tuile Journal du tableau de bord et par l'écran Journal. Les genres et leurs champs
// viennent de crates/gamelog (énumération `Evenement`) et du moteur (solde, lieu, mission suivie, action).
import { formatEcart, formatNombre } from '@copilote/ui';
import type { EvenementJournal } from '@copilote/domaine';
import { nomAction } from './actions';

export type TonJournal = 'ok' | 'accent' | 'attention' | 'danger' | 'neutre';

const GENRES: Record<string, { nom: string; ton: TonJournal }> = {
  solde: { nom: 'Solde', ton: 'ok' },
  lieu: { nom: 'Arrivée', ton: 'accent' },
  lieu_inventaire: { nom: 'Inventaire ouvert', ton: 'neutre' },
  mission_suivie: { nom: 'Mission suivie', ton: 'accent' },
  contrat_accepte: { nom: 'Contrat accepté', ton: 'accent' },
  contrat_identifie: { nom: 'Contrat reconnu', ton: 'neutre' },
  objectif_nouveau: { nom: 'Nouvel objectif', ton: 'accent' },
  objectif_termine: { nom: 'Objectif rempli', ton: 'ok' },
  mission_terminee: { nom: 'Fin de mission', ton: 'neutre' },
  quantum_route: { nom: 'Route calculée', ton: 'accent' },
  quantum_arrivee: { nom: 'Fin du saut', ton: 'accent' },
  achat_marchandise: { nom: 'Achat de marchandise', ton: 'attention' },
  vente_marchandise: { nom: 'Vente de marchandise', ton: 'ok' },
  achat_boutique: { nom: 'Achat en boutique', ton: 'attention' },
  transaction_refusee: { nom: 'Transaction refusée', ton: 'danger' },
  juridiction: { nom: 'Juridiction', ton: 'neutre' },
  armistice: { nom: 'Armistice', ton: 'ok' },
  espace_surveille: { nom: 'Espace surveillé', ton: 'neutre' },
  vaisseau_quitte: { nom: 'Commandes quittées', ton: 'neutre' },
  plan_recu: { nom: 'Plan reçu', ton: 'ok' },
  entree_univers: { nom: "Entrée dans l'univers", ton: 'accent' },
  action_envoyee: { nom: 'Action envoyée', ton: 'neutre' },
  version_jeu: { nom: 'Version du jeu', ton: 'neutre' },
  camera_foip: { nom: 'Webcam choisie', ton: 'neutre' },
  branche_jeu: { nom: 'Branche du jeu', ton: 'neutre' },
};
const ISSUES: Record<string, string> = { complete: 'Réussie', completed: 'Réussie', success: 'Réussie', abandon: 'Abandonnée', abandoned: 'Abandonnée', fail: 'Échouée', failed: 'Échouée' };
const SOURCES: Record<string, string> = { gamelog: 'Journal du jeu', telemetrie: 'Télémétrie', app: 'Copilote' };

/** « objectif_termine » → « Objectif rempli ». Un genre inconnu garde son nom, sans tirets bas. */
export function genreJournal(genre: string): { nom: string; ton: TonJournal } {
  const nom = genre.replaceAll('_', ' ');
  return GENRES[genre] ?? { nom: nom.charAt(0).toUpperCase() + nom.slice(1), ton: 'neutre' };
}
export const sourceJournal = (source: string) => SOURCES[source] ?? source;

/** Un code du jeu rendu lisible : « TDD_Area18 » → « TDD Area18 ». */
export const lisible = (x: unknown) => String(x).replaceAll('_', ' ').trim();
/** Un identifiant (guid, numéro d'objet) ne dit rien au joueur. */
const estIdentifiant = (cle: string, x: unknown) => /(^|_)(id|guid)$/.test(cle) || (typeof x === 'string' && /^[0-9a-f-]{20,}$/i.test(x));

/** Le détail d'un événement, en une phrase courte ; vide s'il n'y a rien d'utile à dire. */
export function detailJournal(e: Pick<EvenementJournal, 'genre' | 'donnees'>): string {
  const d = e.donnees as Record<string, unknown>;
  const morceaux = (...m: (string | null | false | undefined)[]) => m.filter(Boolean).join(', ');
  const aUEC = (x: unknown) => typeof x === 'number' && `${formatNombre(x)} aUEC`;
  switch (e.genre) {
    case 'solde':
      return typeof d.ecart === 'number' ? `${formatEcart(d.ecart)} aUEC` : aUEC(d.aUEC) || '';
    case 'lieu':
      return Array.isArray(d.chemin) ? [...d.chemin].reverse().join(', ') : '';
    case 'mission_suivie':
      return d.titre ? String(d.titre) : 'Plus aucune mission suivie';
    case 'achat_marchandise':
    case 'vente_marchandise':
      return morceaux(typeof d.quantite_scu === 'number' && `${formatNombre(d.quantite_scu)} SCU`, aUEC(d.total ?? d.montant), !!d.boutique && lisible(d.boutique));
    case 'armistice':
    case 'espace_surveille':
      return typeof d.dedans === 'boolean' ? (d.dedans ? 'Entrée' : 'Sortie') : '';
    case 'mission_terminee':
      return ISSUES[String(d.issue).toLowerCase()] ?? lisible(d.issue ?? '');
    case 'action_envoyee': {
      // l'identifiant du jeu (« v_lights ») ne dit rien : on donne le nom du menu Actions ; « ok » va sans dire
      const statut = String(d.statut ?? 'ok');
      return morceaux(typeof d.action === 'string' && nomAction(d.action), statut !== 'ok' && lisible(statut));
    }
    case 'quantum_route':
      return d.depart ? `depuis ${lisible(d.depart)}` : '';
  }
  return morceaux(
    ...Object.entries(d)
      .filter(([cle, x]) => x !== null && x !== '' && typeof x !== 'object' && typeof x !== 'boolean' && !estIdentifiant(cle, x))
      .map(([cle, x]) => (cle === 'prix' ? aUEC(x) || String(x) : typeof x === 'number' ? formatNombre(x) : lisible(x))),
  );
}
