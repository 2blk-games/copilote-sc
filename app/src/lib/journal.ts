// Les événements du journal, dits en français : le nom de chaque genre, sa couleur et son détail utile.
// Partagé par la tuile Journal du tableau de bord et par l'écran Journal. Les genres et leurs champs
// viennent de crates/gamelog (énumération `Evenement`) et du moteur (solde, lieu, mission suivie, action).
import { formatDuree, formatEcart, formatNombre } from '@copilote/ui';
import { NOMS_GRAVITES, NOMS_PARTIES, noterPose, NOTES_POSE, type EvenementJournal } from '@copilote/domaine';
import { nomAction } from './actions';
import { RACCOURCIS_JEU } from './raccourcis';
import raccourcis from '../../../donnees/patchs/5.0.0/raccourcis.json';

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
  saut_quantique: { nom: 'Saut quantique', ton: 'accent' },
  achat_marchandise: { nom: 'Achat de marchandise', ton: 'attention' },
  vente_marchandise: { nom: 'Vente de marchandise', ton: 'ok' },
  achat_boutique: { nom: 'Achat en boutique', ton: 'attention' },
  transaction_refusee: { nom: 'Transaction refusée', ton: 'danger' },
  juridiction: { nom: 'Juridiction', ton: 'neutre' },
  armistice: { nom: 'Armistice', ton: 'ok' },
  espace_surveille: { nom: 'Espace surveillé', ton: 'neutre' },
  pose: { nom: 'Posé', ton: 'ok' },
  vaisseau_quitte: { nom: 'Commandes quittées', ton: 'neutre' },
  vehicule_sol: { nom: 'Véhicule au sol', ton: 'accent' },
  blessure: { nom: 'Blessure', ton: 'attention' },
  soin_lit: { nom: 'Soin au lit médical', ton: 'ok' },
  mort: { nom: 'Mort', ton: 'danger' },
  perte: { nom: 'Perte vue en direct', ton: 'danger' },
  pilotage: { nom: 'Temps aux commandes', ton: 'neutre' },
  plan_recu: { nom: 'Plan reçu', ton: 'ok' },
  entree_univers: { nom: "Entrée dans l'univers", ton: 'accent' },
  action_envoyee: { nom: 'Action envoyée', ton: 'neutre' },
  raccourci: { nom: 'Raccourci', ton: 'neutre' },
  version_jeu: { nom: 'Version du jeu', ton: 'neutre' },
  camera_foip: { nom: 'Webcam choisie', ton: 'neutre' },
  branche_jeu: { nom: 'Branche du jeu', ton: 'neutre' },
};
/** Les actions dont le jeu transmet l'effet (feux, train, portes, énergie…). Le VTOL et « prêt au vol » (déjà allumé) n'en disent rien. */
const { vtol: _vtol, pret: _pret, ...suivies } = raccourcis.commandes;
const VISIBLES = new Set([
  ...Object.values(suivies).flatMap((a) => (typeof a === 'string' ? [a] : Object.values(a))),
  raccourcis.energie.tout, ...Object.values(raccourcis.energie.groupes).map((g) => g.bascule),
]);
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

/** Le détail d'un événement, en une phrase courte ; vide s'il n'y a rien d'utile à dire. `nommer` rend le nom d'un article d'après son code. */
export function detailJournal(e: Pick<EvenementJournal, 'genre' | 'donnees'>, nommer: (code: string) => string = lisible): string {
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
    case 'raccourci':
      return morceaux(RACCOURCIS_JEU.find((r) => r.id === d.raccourci)?.nom, d.clavier === false && 'Windows a refusé le clavier à l\'app');
    case 'action_envoyee': {
      // l'identifiant du jeu (« v_lights ») ne dit rien : on donne le nom du menu Actions ; « ok » va sans dire
      const statut = String(d.statut ?? 'ok');
      // Le jeu a répondu « ok », mais l'état que l'action doit changer n'a pas bougé.
      const muette = statut === 'ok' && VISIBLES.has(String(d.action)) && !!d.change && typeof d.change === 'object' && !Object.keys(d.change).length;
      return morceaux(typeof d.action === 'string' && nomAction(d.action), statut !== 'ok' && lisible(statut), muette && 'aucun changement vu', d.depuis === 'telephone' && 'depuis le téléphone');
    }
    case 'pose': {
      if (typeof d.descente_ms !== 'number') return '';
      const nombre = (x: unknown) => (typeof x === 'number' ? x : 0);
      const note = NOTES_POSE[noterPose({ descenteMs: d.descente_ms, deriveMs: nombre(d.derive_ms), rebonds: nombre(d.rebonds), coquePerdue: nombre(d.coque_perdue) })];
      return morceaux(note.nom.toLowerCase(), `${d.descente_ms.toLocaleString('fr-FR')} m/s`, !!d.vaisseau && lisible(d.vaisseau), !!d.lieu && lisible(d.lieu));
    }
    case 'achat_boutique':
      return morceaux(typeof d.article === 'string' && `${typeof d.quantite === 'number' && d.quantite > 1 ? `${formatNombre(d.quantite)} × ` : ''}${nommer(d.article)}`, aUEC(d.prix));
    case 'blessure':
      return morceaux((NOMS_PARTIES as Record<string, string>)[String(d.partie)], d.gravite === 0 ? 'guérie' : (NOMS_GRAVITES as Record<number, string>)[Number(d.gravite)]);
    case 'vehicule_sol':
      return typeof d.nom === 'string' ? d.nom : morceaux('non reconnu', typeof d.siege === 'string' && lisible(d.siege));
    case 'soin_lit':
      return morceaux(...(Array.isArray(d.parties) ? d.parties : []).map((p) => (NOMS_PARTIES as Record<string, string>)[String(p)]));
    case 'saut_quantique':
      return morceaux([d.depart, d.destination].filter(Boolean).map(lisible).join(' vers '), typeof d.duree_s === 'number' && formatDuree(d.duree_s), typeof d.part_du_plein === 'number' && `${Math.round(d.part_du_plein * 100)} % du plein`);
    case 'perte':
      return morceaux(d.quoi === 'mort' ? 'Mort' : d.quoi === 'vaisseau' ? 'Vaisseau perdu' : 'Commandes quittées en plein combat', !!d.nom && String(d.nom), Array.isArray(d.lieu) && d.lieu.length > 0 && String(d.lieu.at(-1)));
    case 'pilotage':
      return morceaux(!!(d.nom ?? d.vaisseau) && lisible(d.nom ?? d.vaisseau), typeof d.duree_s === 'number' && formatDuree(d.duree_s));
    case 'quantum_route':
      return d.depart ? `depuis ${lisible(d.depart)}` : '';
  }
  return morceaux(
    ...Object.entries(d)
      .filter(([cle, x]) => x !== null && x !== '' && typeof x !== 'object' && typeof x !== 'boolean' && !estIdentifiant(cle, x))
      .map(([cle, x]) => (cle === 'prix' ? aUEC(x) || String(x) : typeof x === 'number' ? formatNombre(x) : lisible(x))),
  );
}
