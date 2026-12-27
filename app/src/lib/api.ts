// Les commandes du moteur Rust (app/src-tauri/src/lib.rs), typées.
import type { Bilan, Essai, Gardee, Materiel, Mesure, Minute } from '@copilote/graphismes';
import type { Film, Resume } from '@copilote/pertes';
import type { Ev } from '@copilote/session';
import type { VoixVaisseau } from '@copilote/voix';
import { invoke } from './pont';
import type { ContexteSouci } from './rapport';
import type { ActionJeu, EvenementJournal, PartieCorps } from '@copilote/domaine';

export interface Config {
  dossierJeu: string | null;
  dossierDonnees: string | null;
  telemetrie: boolean;
  assistantFait: boolean;
  demo: boolean;
  masquerCaptures: boolean;
  /** StarBreaker pour les hologrammes ; null = dossier des données\outils\starbreaker. */
  starbreaker?: string | null;
  /** Profil Joystick Gremlin lu par l'écran Commandes ; null = le dernier ouvert dans Joystick Gremlin. */
  profilGremlin?: string | null;
  /** joystick_gremlin.exe et RSI Launcher.exe ; null = trouvés par l'app. */
  gremlinExe?: string | null;
  lanceurRsi?: string | null;
  /** Sticks que l'écran Lancement cache au jeu ; null = ceux du profil Joystick Gremlin. */
  sticksCaches?: string[] | null;
  /** Ne pas estimer le temps restant en oxygène, en faim et en soif. */
  sansAutonomie?: boolean;
  /** Ne plus fabriquer les modèles 3D tout seul (vaisseau, armure). */
  modelesSurDemande?: boolean;
  /** Ne plus garder la dernière minute avant une perte (ADR 0045). */
  sansBoiteNoire?: boolean;
}

export interface VueConfig {
  config: Config;
  dossierDonnees: string;
  fichierConfig: string;
}

export interface InfoDossierJeu {
  valide: boolean;
  gameLog: boolean;
  version: string | null;
  sauvegardes: number;
  motDePasseTrouve: boolean;
  telemetrieUserCfg: boolean;
  /** Option du jeu « Game Telemetry Actions » : les applications peuvent envoyer des actions. */
  actionsAutorisees: boolean;
}

/** Contrôle après une mise à jour du jeu (app/src-tauri/src/controle.rs) : des faits, sans conclusion. */
export interface FaitsControle {
  installe: { version: string; patch: string | null; construit: string | null } | null;
  installationEnCours: boolean;
  /** Dernière version jouée autre que celle installée. */
  precedente: string | null;
  /** Premier lancement dans la version installée (ms). */
  joueLe: number | null;
  /** Ce que la télémétrie a donné au moins une fois dans cette version. */
  preuves: { connectee: boolean; enJeuLe: number | null; solde: boolean; lieu: boolean; vaisseau: boolean; vol: boolean; pied: boolean; actions: string[] | null };
  /** Événements depuis ce premier lancement, et genres rencontrés avant. */
  vus: [string, number][];
  avant: string[];
  /** Fichiers du jeu qui ne sont plus ceux dont viennent les fiches ; null : pas comparés. */
  fiches: { differents: string[] } | null;
  /** La comparaison peut se faire sur ce PC (StarBreaker présent). */
  comparable: boolean;
}

export interface Traduction {
  id: string;
  nom: string;
  auteurs: string;
  page: string;
  licence: string;
  resume: string;
  pointsFaibles: string[];
  recommandee: boolean;
  qualite: { versionJeu: string; luLe: string; phrasesFrPct: number; textesVariablePerdue: number; accents: boolean };
}

export interface VueTraduction {
  catalogue: Traduction[];
  etat: {
    installee: { id: string; version: string | null; installeeLe: string } | null;
    active: boolean;
    fichierChange: boolean;
    jeuMisAJour: boolean;
    langueEnCours: string | null;
  };
  dossierJeu: string;
  versionJeu: string | null;
  jeuOuvert: boolean;
}

export interface EtatCommandes {
  fichier: string | null;
  erreur: string | null;
  profil: {
    peripheriques: { genre: string; instance: number; produit: string }[];
    liaisons: { carte: string; action: string; entree: string }[];
  };
  materiel: { sticksThrustmaster: number | null; gremlin: boolean | null };
  /** actionmaps.xml tel quel. */
  actuel: FichierTexte | null;
  /** Profils exportés (controls/mappings), du plus récent au plus ancien. */
  profils: FichierTexte[];
  gremlin: FichierTexte | null;
}

/** Écran Lancement (app/src-tauri/src/lancement.rs et hidhide.rs). */
export interface ProfilGremlin { nom: string; chemin: string; modifieMs: number; sticks: string[]; modes: string[] }
export interface EtatGremlin {
  exe: string | null;
  /** null : illisible (avant la 14.3). */
  version: string | null;
  lance: boolean;
  /** Dernier profil ouvert par Joystick Gremlin. */
  charge: string | null;
  /** Profil à utiliser : choisi dans l'app, sinon le dernier ouvert. */
  choisi: string | null;
  profils: ProfilGremlin[];
}
export interface AppareilHid { cle: string; nom: string; vjoy: boolean; cache: boolean; visible: boolean | null }
/** Dernière version publiée d'un outil de joystick, lue sur GitHub. */
export interface Publication { outil: string; etiquette: string; publieeLe: string }
export interface EtatHidHide { installe: boolean; version: string | null; actif: boolean; inverse: boolean; applis: string[]; appareils: AppareilHid[]; erreur: string | null }
export interface EtatJeu { lance: boolean; lanceur: string | null; lanceurOuvert: boolean; lanceurVisible: boolean }
export interface Manette { index: number; vjoy: boolean; axes: number[]; boutons: number; chapeau: number }

export interface FichierTexte { nom: string; chemin: string; xml: string }

export interface IndexHologrammes {
  version_jeu: string;
  /** `en_cours` : génération lancée par l'app ; `echec` : son message si elle a raté ;
   *  `rendu` : 2 pour un modèle en vraies couleurs, absent pour un ancien modèle nu. */
  vaisseaux: Record<string, { nom: string; fichier?: string; genre: string; en_cours?: boolean; echec?: string; rendu?: number }>;
  /** Les dernières tenues portées, la plus récente d'abord (`cleTenue` de @copilote/equipement). */
  tenues?: { cle: string; fichier?: string; en_cours?: boolean; echec?: string; rendu?: number; /** Voir `Personnages.empreinte`. */ personnage?: string }[];
}

/** Les personnages enregistrés dans l'éditeur du jeu, et celui que l'hologramme montre (app/src-tauri/src/lib.rs). */
export interface Personnages {
  /** Le plus récent d'abord ; `modifieLe` en secondes. */
  liste: { fichier: string; modifieLe: number }[];
  /** Un fichier de la liste, `jeu`, ou null : le dernier enregistré. */
  choix: string | null;
  visageDecouvert: boolean;
  empreinte: string;
}

/** Réglages de l'assistant IA (app/src-tauri/src/ia_app.rs). La clé API n'en fait pas partie : elle reste dans le coffre de Windows. */
export interface ReglagesIa { modele: 'econome' | 'equilibre' | 'precis'; plafondUsd: number; web: boolean }
export interface VueIa {
  /** Une clé est enregistrée (sa valeur ne revient jamais dans l'interface). */
  cle: boolean;
  reglages: ReglagesIa;
  mois: string;
  depenseUsd: number;
  questions: number;
  resteUsd: number;
  sites: { domaine: string; fiable_pour: string; limite: string | null }[];
}
export interface QuestionIa {
  question: string;
  precedents: { question: string; reponse: string }[];
  consignes: string;
  outils: { nom: string; description: string; schema: unknown }[];
  web: boolean;
}
export interface ReponseIa {
  texte: string;
  sources: { url: string; titre: string }[];
  outils: string[];
  coutUsd: number;
  modele: ReglagesIa['modele'];
  fin: 'complete' | 'coupee' | 'refus' | 'plafond';
  etat: VueIa;
}

/** Réglages FOIP et suivi de la tête du jeu (app/src-tauri/src/visage.rs). */
export interface VueVisage {
  /** Présents dans le fichier du jeu ; un absent vaut la valeur par défaut du jeu. */
  valeurs: Record<string, number>;
  cameraChoisie: boolean;
  camera: { nom: string; largeur: number; hauteur: number; ips: number; format: string } | null;
  jeuOuvert: boolean;
  peutRevenir: boolean;
}

/** Matériel, réglages graphiques et bilans du jeu (app/src-tauri/src/graphismes.rs). */
export interface VueGraphismes {
  /** Présents dans le fichier du jeu ; un absent vaut la valeur d'origine du jeu. */
  valeurs: Record<string, number>;
  /** Empreinte de ces réglages, la même que sur les minutes mesurées avec eux. */
  profil: string;
  jeuOuvert: boolean;
  peutRevenir: boolean;
  materiel: Materiel | null;
  bilans: Bilan[];
  /** `demarre` : il a déjà tourné avec le jeu ; `effets` et `prereglage` : ceux du Copilote sont là, et chargés. */
  reshade: { version: string | null; fichiers: string[]; demarre: boolean; effets: boolean; prereglage: boolean } | null;
}
export interface MesuresGraphismes { minutes: Gardee<Minute>[]; essais: Gardee<Essai>[] }

/** Panneau sur un téléphone (app/src-tauri/src/telephone_app.rs). */
export interface VueTelephone {
  actif: boolean;
  /** null : le serveur ne tourne pas. */
  port: number | null;
  erreur: string | null;
  /** Les téléphones peuvent envoyer des actions au jeu. */
  actions: boolean;
  adresses: { ip: string; carte: string }[];
  /** Secondes restantes du code d'appairage, null sans code. */
  codeS: number | null;
  appareils: { id: string; nom: string; ajouteLe: number; vuLe: number; connecte: boolean }[];
}
/** Ce que le pare-feu de Windows laisse passer ; `inconnu` : on n'affirme rien. */
export type PareFeu = 'ouvert' | 'ferme' | 'inconnu';
export interface InvitationTelephone { adresse: string; /** Sans avertissement du navigateur. */ directe: boolean; qr: { taille: number; trace: string } }

export const api = {
  telephoneEtat: () => invoke<VueTelephone>('telephone_etat'),
  telephoneActiver: (actif: boolean) => invoke<VueTelephone>('telephone_activer', { actif }),
  telephoneActions: (actif: boolean) => invoke<VueTelephone>('telephone_actions', { actif }),
  telephoneRetirer: (id: string) => invoke<VueTelephone>('telephone_retirer', { id }),
  /** Le QR code d'appairage ; `nouveau` : un code neuf, l'ancien ne marche plus. */
  telephoneInviter: (ip: string, nouveau: boolean) => invoke<InvitationTelephone>('telephone_inviter', { ip, nouveau }),
  telephonePareFeu: () => invoke<PareFeu>('telephone_pare_feu'),
  /** Windows demande l'accord du joueur. */
  telephoneOuvrirPareFeu: () => invoke<PareFeu>('telephone_ouvrir_pare_feu'),
  telephoneCarnet: (carnet: unknown) => invoke<void>('telephone_carnet', { carnet }),
  lireControle: () => invoke<FaitsControle>('lire_controle'),
  /** Deux secondes de lecture du Data.p4k ; le résultat est gardé pour cette version du jeu. */
  comparerFiches: () => invoke<{ differents: string[] }>('comparer_fiches'),
  lireVisage: () => invoke<VueVisage>('lire_visage'),
  /** Jeu fermé seulement. N'écrit que les réglages donnés. */
  enregistrerVisage: (valeurs: Record<string, number>) => invoke<VueVisage>('enregistrer_visage', { valeurs }),
  revenirVisage: () => invoke<VueVisage>('revenir_visage'),
  lireGraphismes: () => invoke<VueGraphismes>('lire_graphismes'),
  /** Jeu fermé seulement. N'écrit que les réglages donnés. */
  enregistrerGraphismes: (valeurs: Record<string, number>) => invoke<VueGraphismes>('enregistrer_graphismes', { valeurs }),
  revenirGraphismes: () => invoke<VueGraphismes>('revenir_graphismes'),
  mesuresGraphismes: () => invoke<MesuresGraphismes>('mesures_graphismes'),
  /** Une mesure par seconde, sur les cinq dernières minutes au plus. */
  directGraphismes: (depuisMs: number) => invoke<[number, Mesure][]>('direct_graphismes', { depuisMs }),
  garderEssaiGraphismes: (tsMs: number, versionJeu: string | null, essai: Essai) => invoke<void>('garder_essai_graphismes', { tsMs, versionJeu, essai }),
  effacerMesuresGraphismes: () => invoke<void>('effacer_mesures_graphismes'),
  /** Écrit le préréglage ReShade dans le dossier du Copilote et le montre dans l'explorateur. */
  preparerPresetGraphismes: () => invoke<string>('preparer_preset_graphismes'),
  iaEtat: () => invoke<VueIa>('ia_etat'),
  /** Chaîne vide = effacer la clé. */
  iaEnregistrerCle: (cle: string) => invoke<VueIa>('ia_enregistrer_cle', { cle }),
  iaEnregistrerReglages: (reglages: ReglagesIa) => invoke<VueIa>('ia_enregistrer_reglages', { reglages }),
  /** Un appel payant : seulement sur un clic du joueur. */
  iaDemander: (question: QuestionIa) => invoke<ReponseIa>('ia_demander', { question }),
  iaResultatOutil: (id: number, resultat: string | null, erreur: string | null) => invoke<void>('ia_resultat_outil', { id, resultat, erreur }),
  iaAnnuler: () => invoke<void>('ia_annuler'),
  blessureSoignee: (partie: PartieCorps) => invoke<void>('blessure_soignee', { partie }),
  /** Signaler un souci (app/src-tauri/src/souci.rs). Rien ne part : fichier ou presse-papiers, sur un clic. */
  souciContexte: () => invoke<ContexteSouci>('souci_contexte'),
  souciOublierPanne: () => invoke<void>('souci_oublier_panne'),
  /** Le texte sans pseudo, nom de session, adresse, clé ni identifiant. */
  souciNettoyer: (texte: string) => invoke<string>('souci_nettoyer', { texte }),
  souciCopier: (texte: string) => invoke<void>('souci_copier', { texte }),
  /** null : le joueur a annulé. */
  souciEnregistrer: (texte: string) => invoke<string | null>('souci_enregistrer', { texte }),
  /** Le fichier de réglages : le joueur choisit l'emplacement dans la fenêtre de Windows. */
  reglagesEnregistrer: (contenu: string) => invoke<boolean>('reglages_enregistrer', { contenu }),
  reglagesOuvrir: () => invoke<string | null>('reglages_ouvrir'),
  lireConfig: () => invoke<VueConfig>('lire_config'),
  enregistrerConfig: (config: Config) => invoke<void>('enregistrer_config', { config }),
  detecterJeu: () => invoke<string[]>('detecter_jeu'),
  inspecterDossierJeu: (chemin: string) => invoke<InfoDossierJeu>('inspecter_dossier_jeu', { chemin }),
  activerTelemetrieUserCfg: (chemin: string) => invoke<void>('activer_telemetrie_user_cfg', { chemin }),
  enregistrerMotDePasse: (motDePasse: string) => invoke<void>('enregistrer_mot_de_passe', { motDePasse }),
  derniersEvenements: (n: number, genre?: string) =>
    invoke<EvenementJournal[]>('derniers_evenements', { n, genre: genre ?? null }),
  statsJournal: () => invoke<{ total: number; parGenre: [string, number][]; fichier: string }>('stats_journal'),
  /** Tous les événements de ces genres depuis cet instant, du plus ancien au plus récent. */
  historiqueEvenements: (genres: string[], depuisMs = 0) => invoke<Ev[]>('historique_evenements', { genres, depuisMs }),
  /** Les dernières minutes gardées, sans leurs relevés ; la clé d'un film est l'heure de la perte. */
  lirePertes: () => invoke<Gardee<Resume>[]>('lire_pertes'),
  lirePerte: (tsMs: number) => invoke<Gardee<Film> | null>('lire_perte', { tsMs }),
  annoterPerte: (tsMs: number, note: string, epingle: boolean) => invoke<void>('annoter_perte', { tsMs, note, epingle }),
  effacerPerte: (tsMs: number) => invoke<void>('effacer_perte', { tsMs }),
  /** Garde la minute qui vient de passer et rend sa clé. */
  garderMinute: () => invoke<number>('garder_minute'),
  importerHistorique: () => invoke<{ fichiers: number; evenements: number }>('importer_historique'),
  /** `ecran` (2e écran complet) ou `panneau-<id>`. */
  ouvrirFenetre: (vue: string) => invoke<void>('ouvrir_fenetre', { vue }),
  fenetreFocusable: (focusable: boolean) => invoke<void>('fenetre_focusable', { focusable }),
  /** OCR du panneau de scan de minage ; null si aucun panneau visible. */
  lireScan: () => invoke<{ masse: number; resistance: number; instabilite: number | null } | null>('lire_scan'),
  personnages: () => invoke<Personnages>('personnages'),
  reglerPersonnage: (choix: string | null, visageDecouvert: boolean) => invoke<void>('regler_personnage', { choix, visageDecouvert }),
  hologrammesIndex: () => invoke<IndexHologrammes | null>('hologrammes_index'),
  hologramme: (fichier: string) => invoke<ArrayBuffer>('hologramme', { fichier }),
  /** Le modèle 3D du SOL-R (écran Commandes) est-il déjà sur ce PC ? */
  modeleStickPresent: () => invoke<boolean>('modele_stick_present'),
  /** Télécharge ce modèle chez son auteur. Seulement sur un clic du joueur. */
  telechargerModeleStick: () => invoke<void>('telecharger_modele_stick'),
  modeleStick: () => invoke<ArrayBuffer>('modele_stick'),
  /** Demande le modèle d'un objet du jeu (clic du joueur) ; il arrive dans l'index quelques secondes après. */
  genererHologramme: (classe: string, nom: string) => invoke<void>('generer_hologramme', { classe, nom }),
  /** HUD sur le jeu : fenêtre transparente toujours devant, posée dans un coin de l'écran principal. */
  reglerHud: (affiche: boolean, ancre: string, marge: number, largeur: number, hauteur: number) =>
    invoke<void>('regler_hud', { affiche, ancre, marge, largeur, hauteur }),
  /** Raccourcis clavier qui marchent pendant le jeu : remplace tout, rend ceux que Windows a refusés. */
  reglerRaccourcis: (raccourcis: { id: string; touche: string }[]) =>
    invoke<{ id: string; raison: 'prise' | 'refusee' }[]>('regler_raccourcis', { raccourcis }),
  /** La voix (app/src-tauri/src/voix_app.rs, ADR 0032). */
  voixEtat: () => invoke<VueVoix>('voix_etat'),
  /** Réglages du jeu pour la voix du vaisseau, lus seulement. */
  voixVaisseau: () => invoke<VoixVaisseau>('voix_vaisseau'),
  voixTelecharger: (id: string) => invoke<void>('voix_telecharger', { id }),
  voixAnnulerTelechargement: () => invoke<void>('voix_annuler_telechargement'),
  voixSupprimer: (id: string) => invoke<void>('voix_supprimer', { id }),
  voixOrdre: (ordre: Record<string, unknown>) => invoke<void>('voix_ordre', { ordre }),
  /** Envoie l'action demandée à voix haute. Le moteur Rust n'en accepte qu'une par phrase entendue. */
  voixAction: (nom: string) => invoke<StatutAction>('voix_action', { nom }),
  voixNoter: (donnees: Record<string, unknown>) => invoke<void>('voix_noter', { donnees }),
  /** Touche à tenir pour parler ; null = aucune. */
  voixTouche: (touche: string | null, autres: string[]) => invoke<void>('voix_touche', { touche, autres }),
  /** Boutons de sticks lus pendant le jeu : remplace tout. `capture` : l'app attend celui que le joueur va presser. */
  reglerBoutons: (boutons: { id: string; bouton: string; geste: 'court' | 'long' | 'tenu' }[], capture: boolean) => invoke<void>('regler_boutons', { boutons, capture }),
  /** Pose le Copilote sur le jeu, qui garde le clavier. */
  poserSurLeJeu: () => invoke<void>('poser_sur_le_jeu'),
  /** Rend le clavier à la fenêtre d'avant le raccourci (le jeu), sinon réduit l'app. */
  revenirAuJeu: () => invoke<void>('revenir_au_jeu'),
  etatCommandes: () => invoke<EtatCommandes>('etat_commandes'),
  /** Écrit `layout_<nom>.xml` à côté des exports du jeu ; rend son chemin. N'écrase rien. */
  ecrireProfilCommandes: (nom: string, contenu: string) => invoke<string>('ecrire_profil_commandes', { nom, contenu }),
  lancementGremlin: () => invoke<EtatGremlin>('lancement_gremlin'),
  /** `regler` : fenêtre ouverte pour modifier le profil ; sinon profil actif, fenêtre réduite. */
  lancementOuvrirGremlin: (profil: string | null, regler: boolean) => invoke<void>('lancement_ouvrir_gremlin', { profil, regler }),
  lancementFermerGremlin: (forcer: boolean) => invoke<void>('lancement_fermer_gremlin', { forcer }),
  lancementCopierProfil: (profil: string, nom: string) => invoke<string>('lancement_copier_profil', { profil, nom }),
  lancementHidHide: () => invoke<EtatHidHide>('lancement_hidhide'),
  lancementMasquer: (masquer: boolean, cles: string[]) => invoke<EtatHidHide>('lancement_masquer', { masquer, cles }),
  /** Les manettes que voit un programme ordinaire, donc le jeu. `relire` : refaire la liste. */
  lancementManettes: (relire: boolean) => invoke<Manette[]>('lancement_manettes', { relire }),
  lancementJeu: () => invoke<EtatJeu>('lancement_jeu'),
  lancementOuvrirLanceur: () => invoke<void>('lancement_ouvrir_lanceur'),
  /** Une demande à GitHub par outil ; rien du joueur n'est envoyé. */
  versionsOutils: () => invoke<Publication[]>('versions_outils'),
  actionsJeu: () => invoke<ActionJeu[]>('actions_jeu'),
  /** Une action par appui du joueur, jamais automatiquement (licence du SDK). */
  declencherAction: (nom: string, maintienMs?: number) =>
    invoke<StatutAction>('declencher_action', { nom, maintienMs: maintienMs ?? null }),
  /** Les noms que la traduction installée donne à ces clés ; vide sans traduction. */
  nomsDuJeu: (cles: string[]) => invoke<Record<string, string>>('noms_du_jeu', { cles }),
  /** Dans le presse-papiers du PC, même quand la fenêtre n'a pas le focus. */
  copierTexte: (texte: string) => invoke<void>('copier_texte', { texte }),
  /** La position que /showlocation a copiée ; null pour tout autre contenu, qui ne sort pas du moteur (ADR 0034). */
  lirePosition: () => invoke<{ p: [number, number, number]; le: number } | null>('lire_position'),
  /** Chaque position copiée part vers « position-lue » ; coupé, le presse-papiers n'est plus regardé. */
  suivrePosition: (actif: boolean) => invoke<void>('suivre_position', { actif }),
  lireTraductions: () => invoke<VueTraduction>('lire_traductions'),
  installerTraduction: (id: string) => invoke<VueTraduction>('installer_traduction', { id }),
  activerTraduction: (actif: boolean) => invoke<VueTraduction>('activer_traduction', { actif }),
  desinstallerTraduction: () => invoke<VueTraduction>('desinstaller_traduction'),
};

export interface VueVoix {
  /** Le moteur de voix est installé avec cette version de l'app. */
  moteur: boolean;
  modeles: { id: string; taille: number; present: boolean }[];
  telechargement: string | null;
}

export type StatutAction = 'ok' | 'inconnue' | 'carte_inactive' | 'trop_rapide' | 'echec' | 'maintien_interdit' | 'bloquee';

/** Active ou coupe le mode démo, en gardant le reste des réglages. */
export async function basculerDemo(demo: boolean) {
  const { config } = await api.lireConfig();
  await api.enregistrerConfig({ ...config, demo });
}
