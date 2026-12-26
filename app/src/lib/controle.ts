// Contrôle après une mise à jour du jeu (ADR 0025) : ce que l'app conclut des faits relevés sur le PC.
// Rien n'est lu ni écrit ici : tout se teste. Une chose pas encore rencontrée « attend », elle n'est jamais
// déclarée cassée ; « ne répond plus » demande une preuve (une autre source l'a vue passer).
import type { EtatTelemetrie } from '@copilote/domaine';
import type { FaitsControle, InfoDossierJeu, VueTraduction } from './api';
import type { EtapeVisage } from './visage';

/** `ok` vérifié dans cette version ; `attente` se vérifie en jouant ; `attention` à regarder ; `casse` ne répond plus. */
export type StatutPoint = 'ok' | 'attente' | 'attention' | 'casse';
export interface Point {
  id: string;
  nom: string;
  statut: StatutPoint;
  resume: string;
  detail?: string;
  /** Où aller pour corriger : module et vue. */
  aller?: { nom: string; module: string; vue?: string };
}

export interface Releve {
  faits: FaitsControle;
  info: InfoDossierJeu | null;
  /** Le joueur veut la télémétrie. */
  telemetrieVoulue: boolean;
  connexion: EtatTelemetrie;
  traduction: VueTraduction | null;
  /** `null` : le joueur n'a pas de sticks. */
  commandes: { lues: boolean; problemes: number } | null;
  /** `null` : le joueur n'a pas de webcam. */
  visage: Pick<EtapeVisage, 'etat' | 'resume' | 'points'> | null;
  /** Des performances ont été mesurées dans une version d'avant, pas encore assez dans celle-ci. `null` : jamais mesurées. */
  aRemesurer: boolean | null;
  /** Actions que le jeu acceptait avant, et celles derrière un bouton de l'app. */
  actionsConnues: string[];
  actionsUtiles: string[];
  nomAction: (id: string) => string;
  /** Versions exactes du jeu pour lesquelles les fiches de l'app ont été lues ou comparées. */
  fiches: { patch: string; verifiees: string[] };
  maintenant: number;
}

/** En jeu depuis moins que cela, une donnée absente peut encore arriver. */
const PATIENCE_MS = 3 * 60_000;
const s = (n: number) => (n > 1 ? 's' : '');
const liste = (l: string[]) => (l.length < 2 ? (l[0] ?? '') : `${l.slice(0, -1).join(', ')} et ${l.at(-1)}`);

/** Le jeu installé n'est pas celui de la dernière partie connue. */
export const nouvelleVersion = (f: FaitsControle | null) => !!f?.installe && !!f.precedente && f.precedente !== f.installe.version;

export function controler(r: Releve): Point[] {
  const { faits: f, info } = r;
  if (!f.installe) return [{ id: 'jeu', nom: 'Jeu installé', statut: 'attention', resume: 'Version du jeu introuvable', detail: 'Choisis le dossier du jeu dans Paramètres. S\'il est déjà bon, le fichier build_manifest.id du jeu manque ou a changé de forme.', aller: { nom: 'Ouvrir les réglages', module: 'parametres', vue: 'reglages' } }];
  const vu = (...genres: string[]) => f.vus.some(([g]) => genres.includes(g));
  const p = f.preuves;
  const entre = vu('entree_univers') || !!p.enJeuLe;
  const installe = !!p.enJeuLe && r.maintenant - p.enJeuLe > PATIENCE_MS;
  const points: Point[] = [];

  points.push(f.installationEnCours
    ? { id: 'jeu', nom: 'Jeu installé', statut: 'attente', resume: 'Installation en cours', detail: 'Le lanceur RSI écrit encore les fichiers du jeu. Le contrôle reprend tout seul quand il a fini.' }
    : { id: 'jeu', nom: 'Jeu installé', statut: 'ok', resume: f.installe.version });

  // Ce qui se lit dans les fichiers, sans lancer le jeu.
  const reglages = { nom: 'Ouvrir les réglages', module: 'parametres', vue: 'reglages' };
  if (!r.telemetrieVoulue) points.push({ id: 'lien', nom: 'Réglages du lien', statut: 'ok', resume: 'Télémétrie coupée dans tes réglages' });
  else if (!info?.valide) points.push({ id: 'lien', nom: 'Réglages du lien', statut: 'attention', resume: 'Dossier du jeu illisible', aller: reglages });
  else if (!info.telemetrieUserCfg && !info.motDePasseTrouve) points.push({ id: 'lien', nom: 'Réglages du lien', statut: 'casse', resume: 'La télémétrie est coupée dans le jeu', detail: 'La mise à jour a pu remettre les options à zéro. Le bouton « L\'activer pour moi » des réglages la rallume.', aller: reglages });
  else if (!info.actionsAutorisees) points.push({ id: 'lien', nom: 'Réglages du lien', statut: 'attention', resume: 'Le jeu refuse les actions du Copilote', detail: 'Dans le jeu : Options › Comms, FOIP, VR & Head Tracking, tout en bas, active « Game Telemetry Actions ».' });
  else points.push({ id: 'lien', nom: 'Réglages du lien', statut: 'ok', resume: 'Télémétrie et actions toujours autorisées' });

  if (r.commandes) {
    const aller = { nom: 'Ouvrir l\'écran Commandes', module: 'commandes' };
    points.push(!r.commandes.lues ? { id: 'commandes', nom: 'Tes commandes', statut: 'casse', resume: 'Commandes du jeu illisibles', aller }
      : r.commandes.problemes ? { id: 'commandes', nom: 'Tes commandes', statut: 'attention', resume: `${r.commandes.problemes} point${s(r.commandes.problemes)} à voir`, aller }
      : { id: 'commandes', nom: 'Tes commandes', statut: 'ok', resume: 'Toujours en place' });
  }

  const t = r.traduction;
  if (t?.etat.installee) {
    const aller = { nom: 'Ouvrir la traduction', module: 'parametres', vue: 'traduction' };
    const nom = t.catalogue.find((x) => x.id === t.etat.installee!.id)?.nom ?? 'Traduction';
    points.push(!t.etat.active ? { id: 'traduction', nom: 'Traduction', statut: 'attention', resume: `${nom} est installée mais coupée`, aller }
      : t.etat.fichierChange ? { id: 'traduction', nom: 'Traduction', statut: 'attention', resume: 'Son fichier a changé ou disparu', aller }
      : t.etat.jeuMisAJour ? { id: 'traduction', nom: 'Traduction', statut: 'attention', resume: 'Installée pour un autre patch', detail: 'Les textes nouveaux peuvent s\'afficher sous forme de codes tant qu\'elle n\'est pas mise à jour.', aller }
      : { id: 'traduction', nom: 'Traduction', statut: 'ok', resume: `${nom} toujours active` });
  }

  if (r.visage) points.push({
    id: 'visage', nom: 'Webcam et tête', statut: r.visage.etat === 'ok' ? 'ok' : 'attention', resume: r.visage.resume,
    detail: r.visage.points.length > 1 ? `${r.visage.points.join('. ')}.` : undefined,
    aller: r.visage.etat === 'ok' ? undefined : { nom: 'Régler la webcam', module: 'visage' },
  });

  const { patch, verifiees } = r.fiches;
  const change = f.fiches?.differents ?? [];
  points.push(verifiees.includes(f.installe.version) || (f.fiches && !change.length) ? { id: 'fiches', nom: 'Fiches du jeu', statut: 'ok', resume: 'Comparées : rien n\'a changé', detail: 'Vaisseaux, armes, missions, minage et noms sont ceux de cette version. Les prix viennent des joueurs, à part.' }
    : change.length ? { id: 'fiches', nom: 'Fiches du jeu', statut: 'attention', resume: 'La mise à jour a changé des fiches', detail: `Des valeurs ont pu bouger (${liste(change.map(nomFichierJeu))}). Elles seront bonnes avec la prochaine version du Copilote.` }
    : f.installe.patch === patch ? { id: 'fiches', nom: 'Fiches du jeu', statut: 'attention', resume: 'Pas encore comparées à ce correctif', detail: `Vaisseaux, armes, missions et minage viennent de la ${verifiees.at(-1)}. Une valeur a pu changer. Une version du Copilote les remettra à jour si c'est le cas.` }
    : { id: 'fiches', nom: 'Fiches du jeu', statut: 'attention', resume: `Encore celles de la ${patch}`, detail: `Le jeu est passé en ${f.installe.patch ?? f.installe.version}. Vaisseaux, armes, missions et minage peuvent être faux jusqu'à la prochaine version du Copilote.` });

  // Ce que seul le jeu lancé peut prouver.
  const manque = f.avant.filter((g) => NOMS_LIGNES[g] && !vu(g)).map((g) => NOMS_LIGNES[g]);
  points.push(!f.joueLe ? { id: 'journal', nom: 'Journal du jeu', statut: 'attente', resume: 'Se vérifie au premier lancement' }
    : p.enJeuLe && installe && !vu('entree_univers') ? { id: 'journal', nom: 'Journal du jeu', statut: 'casse', resume: 'L\'entrée en jeu n\'y est plus reconnue', detail: 'La télémétrie te voit en jeu, le journal non : le jeu a sans doute changé sa façon d\'écrire. Bilan de session et contrats peuvent être faux.' }
    : !entre ? { id: 'journal', nom: 'Journal du jeu', statut: 'attente', resume: 'Lu, en attente de ton entrée en jeu' }
    : { id: 'journal', nom: 'Journal du jeu', statut: 'ok', resume: 'Lu et reconnu', detail: manque.length ? `Pas encore revu dans cette version : ${liste(manque)}.` : undefined });

  if (r.telemetrieVoulue) {
    const absents = [!p.solde && 'le solde', !p.lieu && 'le lieu'].filter((x) => x !== false);
    points.push(r.connexion === 'refusee' ? { id: 'telemetrie', nom: 'Télémétrie', statut: 'casse', resume: 'Le jeu refuse le mot de passe', detail: 'Relance le Copilote pour qu\'il relise celui du jeu. Sinon, copie-le depuis les options du jeu dans les réglages.', aller: reglages }
      : p.enJeuLe && !absents.length ? { id: 'telemetrie', nom: 'Télémétrie', statut: 'ok', resume: 'Solde et lieu reçus' }
      : installe ? { id: 'telemetrie', nom: 'Télémétrie', statut: 'casse', resume: `Le jeu ne transmet plus ${liste(absents)}` }
      : p.connectee ? { id: 'telemetrie', nom: 'Télémétrie', statut: 'attente', resume: 'Reliée, en attente de ta partie' }
      : vu('entree_univers') ? { id: 'telemetrie', nom: 'Télémétrie', statut: 'attention', resume: 'Rien reçu pendant ta partie', detail: 'Normal si le Copilote était fermé. Sinon, regarde si « Game Telemetry » est toujours allumée dans les options du jeu.' }
      : { id: 'telemetrie', nom: 'Télémétrie', statut: 'attente', resume: 'Se vérifie en jeu' });

    points.push(p.vaisseau && p.vol ? { id: 'vaisseau', nom: 'Vaisseau et vol', statut: 'ok', resume: 'Vaisseau et instruments reçus' }
      : installe && !p.vaisseau && vu('vaisseau_quitte', 'quantum_route') ? { id: 'vaisseau', nom: 'Vaisseau et vol', statut: 'casse', resume: 'Tu as piloté, mais le jeu n\'a rien transmis' }
      : { id: 'vaisseau', nom: 'Vaisseau et vol', statut: 'attente', resume: 'Se vérifie aux commandes d\'un vaisseau' });

    if (info?.actionsAutorisees) {
      const parties = p.actions ? r.actionsConnues.filter((a) => !p.actions!.includes(a)) : [];
      const utiles = parties.filter((a) => r.actionsUtiles.includes(a));
      const noms = (l: string[]) => liste([...new Set(l.map(r.nomAction))].slice(0, 6)) + (l.length > 6 ? '…' : '');
      points.push(!p.actions
        ? installe ? { id: 'actions', nom: 'Boutons d\'action', statut: 'casse', resume: 'Le jeu ne donne plus la liste des actions' } : { id: 'actions', nom: 'Boutons d\'action', statut: 'attente', resume: 'Se vérifie en jeu' }
        : utiles.length ? { id: 'actions', nom: 'Boutons d\'action', statut: 'casse', resume: `${utiles.length} bouton${s(utiles.length)} du Copilote refusé${s(utiles.length)} par le jeu`, detail: `Le jeu ne l${utiles.length > 1 ? 'es' : '\''}accepte plus : ${noms(utiles)}.` }
        : parties.length ? { id: 'actions', nom: 'Boutons d\'action', statut: 'attention', resume: `${parties.length} action${s(parties.length)} retirée${s(parties.length)} par le jeu`, detail: `Aucune n'est derrière un bouton principal : ${noms(parties)}.` }
        : { id: 'actions', nom: 'Boutons d\'action', statut: 'ok', resume: `Les ${r.actionsConnues.length} actions connues sont acceptées` });
    }
  }

  points.push(vu('contrat_accepte', 'objectif_nouveau', 'objectif_termine') ? { id: 'missions', nom: 'Missions', statut: 'ok', resume: 'Contrats et objectifs reconnus' }
    : { id: 'missions', nom: 'Missions', statut: 'attente', resume: 'Se vérifie au premier contrat accepté' });
  points.push(vu('quantum_route', 'quantum_arrivee') ? { id: 'quantum', nom: 'Sauts quantiques', statut: 'ok', resume: 'Trajets reconnus' }
    : vu('saut_quantique') ? { id: 'quantum', nom: 'Sauts quantiques', statut: 'attention', resume: 'Le journal ne les annonce plus', detail: 'La télémétrie les compte toujours : durée et carburant restent justes.' }
    : { id: 'quantum', nom: 'Sauts quantiques', statut: 'attente', resume: 'Se vérifie au premier saut' });
  points.push(vu('armure_portee') ? { id: 'tenue', nom: 'Armure portée', statut: 'ok', resume: 'Tenue reconnue' }
    : installe && f.avant.includes('armure_portee') ? { id: 'tenue', nom: 'Armure portée', statut: 'attention', resume: 'Tenue pas reconnue depuis la mise à jour', detail: 'Normal si tu ne portes rien. Sinon, l\'alerte de climat ne marche plus.' }
    : { id: 'tenue', nom: 'Armure portée', statut: 'attente', resume: 'Se vérifie en jeu, en tenue' });
  if (r.aRemesurer !== null) points.push(r.aRemesurer
    ? { id: 'performances', nom: 'Performances', statut: 'attente', resume: 'Se mesurent en jouant', detail: 'Dix minutes de jeu suffisent pour comparer avec la version d\'avant.', aller: { nom: 'Voir les mesures', module: 'graphismes', vue: 'mesures' } }
    : { id: 'performances', nom: 'Performances', statut: 'ok', resume: 'Mesurées dans cette version' });
  return points;
}

const FICHIERS_JEU: [string, string][] = [['Game2.dcb', 'vaisseaux, armes, missions et minage'], ['defaultProfile', 'commandes'], ['global.ini', 'textes']];
const nomFichierJeu = (f: string) => { const n = FICHIERS_JEU.find(([x]) => f.includes(x)); return n ? n[1] + (f.includes('english') ? ' anglais' : f.includes('french') ? ' français' : '') : f; };

/** Les lignes du journal du jeu dont l'app se sert, en mots. Les autres genres ne sont pas nommés au joueur. */
const NOMS_LIGNES: Record<string, string> = {
  achat_marchandise: 'achats de marchandises', vente_marchandise: 'ventes de marchandises', achat_boutique: 'achats en boutique',
  contrat_accepte: 'contrats', mission_terminee: 'fins de mission', plan_recu: 'plans reçus', juridiction: 'juridictions',
  armistice: 'zones d\'armistice', quantum_route: 'trajets quantiques', vaisseau_quitte: 'sorties de vaisseau',
};

export interface Bilan { ok: number; attente: number; aVoir: Point[]; casses: Point[] }
export const bilan = (points: Point[]): Bilan => ({
  ok: points.filter((p) => p.statut === 'ok').length,
  attente: points.filter((p) => p.statut === 'attente').length,
  aVoir: points.filter((p) => p.statut === 'attention'),
  casses: points.filter((p) => p.statut === 'casse'),
});

/** Le bilan en une phrase, pour la bulle et l'en-tête de l'écran. */
export function phraseBilan(b: Bilan): string {
  const total = b.ok + b.attente + b.aVoir.length + b.casses.length;
  const morceaux = [`${b.ok} point${s(b.ok)} vérifié${s(b.ok)} sur ${total}`];
  if (b.casses.length) morceaux.push(`${b.casses.length} ne répond${b.casses.length > 1 ? 'ent' : ''} plus`);
  if (b.aVoir.length) morceaux.push(`${b.aVoir.length} à voir`);
  if (b.attente) morceaux.push(`${b.attente} se vérifie${b.attente > 1 ? 'nt' : ''} en jouant`);
  return `${morceaux.join(', ')}.`;
}

export interface Annonce { cle: string; ton: 'info' | 'attention' | 'ok'; titre: string; texte: string }
/** La bulle à montrer, ou rien. `cle` change quand il y a du neuf à dire : une bulle fermée le reste jusque-là. */
export function annoncer(f: FaitsControle, points: Point[]): Annonce | null {
  if (!nouvelleVersion(f) || f.installationEnCours) return null;
  const b = bilan(points), version = f.installe!.version;
  if (b.casses.length) return {
    cle: `${version}|casse|${b.casses.map((p) => p.id).join()}`, ton: 'attention',
    titre: 'Depuis la mise à jour du jeu', texte: b.casses.map((p) => `${p.nom} : ${p.resume}`).join('\n'),
  };
  if (!b.attente) return { cle: `${version}|fini`, ton: 'ok', titre: 'Contrôle après mise à jour terminé', texte: b.aVoir.length ? `Tout répond. À regarder : ${liste(b.aVoir.map((p) => p.nom))}.` : 'Tout répond dans la nouvelle version du jeu.' };
  // Déjà en partie : le reste se vérifie sans déranger.
  if (f.preuves.enJeuLe) return null;
  return { cle: `${version}|installe`, ton: 'info', titre: 'Star Citizen a été mis à jour', texte: phraseBilan(b) };
}
