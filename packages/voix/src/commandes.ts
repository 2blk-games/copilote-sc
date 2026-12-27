// Ce que le joueur peut dire. Une phrase lance UNE action (licence du SDK, section 4) : aucune commande
// n'en enchaîne plusieurs. Les identifiants des actions viennent du paquet du patch (voix.json).
import type { EtatDirect } from '@copilote/domaine';

export type GroupeCommande = 'questions' | 'vol' | 'modes' | 'energie' | 'portes' | 'pied' | 'app';
export const GROUPES_COMMANDES: { id: GroupeCommande; nom: string; aide?: string }[] = [
  { id: 'questions', nom: 'Questions', aide: 'Le Copilote répond à voix haute. Rien ne part vers le jeu.' },
  { id: 'app', nom: 'Le Copilote', aide: 'Il change d\'écran ou de façon de parler. Rien ne part vers le jeu.' },
  { id: 'vol', nom: 'Vol' }, { id: 'modes', nom: 'Modes' }, { id: 'energie', nom: 'Énergie et feux' }, { id: 'portes', nom: 'Portes' }, { id: 'pied', nom: 'À pied' },
];

export interface CommandeVocale {
  id: string;
  nom: string;
  groupe: GroupeCommande;
  /** Ce qui se dit. La première phrase sert d'exemple. */
  phrases: string[];
  /** Façons dont le moteur écrit souvent la phrase (relevées sur des voix d'essai). Jamais montrées. */
  entendus?: string[];
  /** `jeu` : envoie l'action du même nom dans voix.json. */
  genre: 'jeu' | 'question' | 'app';
  /** Coupée tant que le joueur ne l'allume pas : une erreur coûterait cher. */
  risque?: string;
  /** Dit une fois l'effet vu dans la télémétrie. */
  fait?: string;
  /** L'état attendu, quand la télémétrie le donne : `true` atteint, `false` pas encore, `null` inconnu. */
  atteint?: (e: EtatDirect) => boolean | null;
  /** L'annonce qui dirait la même chose, à taire. */
  annonce?: string;
}

const v = <T>(x: T | null | undefined, f: (x: T) => boolean): boolean | null => (x == null ? null : f(x));
const jeu = (id: string, nom: string, groupe: GroupeCommande, phrases: string[], fait?: string, atteint?: CommandeVocale['atteint'], plus: Partial<CommandeVocale> = {}): CommandeVocale =>
  ({ id, nom, groupe, phrases, genre: 'jeu', fait, atteint, ...plus });
const question = (id: string, nom: string, phrases: string[], entendus?: string[]): CommandeVocale => ({ id, nom, groupe: 'questions', phrases, genre: 'question', entendus });
const app = (id: string, nom: string, phrases: string[]): CommandeVocale => ({ id, nom, groupe: 'app', phrases, genre: 'app' });

export const COMMANDES: CommandeVocale[] = [
  question('mission', 'Lire la mission suivie', ['où en est ma mission', 'lis ma mission', 'c\'est quoi ma mission', 'prochain objectif']),
  question('vaisseau', 'État du vaisseau', ['état du vaisseau', 'comment va le vaisseau']),
  question('depart', 'Liste de départ', ['liste de départ', 'vérification avant départ', 'on est prêts à partir']),
  question('carburant', 'Carburant', ['combien de carburant', 'niveau de carburant', 'il reste combien de carburant']),
  question('saut', 'Temps avant l\'arrivée', ['on arrive quand', 'combien de temps avant l\'arrivée', 'temps de trajet']),
  question('lieu', 'Où je suis', ['où suis-je', 'on est où', 'je suis où'], ['vous suivez', 'où switch']),
  question('solde', 'Mon argent', ['combien d\'argent j\'ai', 'mon solde', 'j\'ai combien d\'argent']),
  question('sante', 'Mon état', ['comment je vais', 'mon état de santé', 'état de santé']),
  question('minuteurs', 'Mes minuteurs', ['mes minuteurs', 'où en sont mes minuteurs']),
  question('heure', 'L\'heure', ['quelle heure est-il', 'il est quelle heure']),

  app('repete', 'Répéter', ['répète', 'répète s\'il te plaît', 'tu peux répéter']),
  app('silence', 'Se taire', ['silence', 'tais-toi', 'chut']),
  app('parle_moins', 'Parler moins', ['parle moins', 'sois plus discret']),
  app('parle_plus', 'Parler plus', ['parle plus', 'sois plus bavard']),
  app('hud', 'Afficher ou masquer le HUD', ['affiche le hud', 'masque le hud', 'cache le hud']),
  app('ecran_tableau', 'Écran Tableau de bord', ['affiche le tableau de bord', 'montre le tableau de bord']),
  app('ecran_carte', 'Écran Carte', ['affiche la carte', 'montre la carte']),
  app('ecran_missions', 'Écran Missions', ['affiche les missions', 'montre les missions']),
  app('ecran_trading', 'Écran Trading', ['affiche le trading', 'montre le commerce', 'affiche le commerce']),
  app('ecran_minage', 'Écran Minage', ['affiche le minage', 'montre le minage']),
  app('ecran_hangar', 'Écran Hangar', ['affiche le hangar', 'montre le hangar']),
  app('ecran_session', 'Écran Session', ['affiche la session', 'montre la session']),

  jeu('train_sortir', 'Sortir le train', 'vol', ['sors le train', 'sors le train d\'atterrissage', 'train d\'atterrissage', 'déploie le train'], 'Train sorti.', (e) => v(e.vol?.train, (t) => t === 'sorti'), { annonce: 'train' }),
  jeu('train_rentrer', 'Rentrer le train', 'vol', ['rentre le train', 'rentre le train d\'atterrissage', 'range le train'], 'Train rentré.', (e) => v(e.vol?.train, (t) => t === 'rentre'), { annonce: 'train', entendus: ['entre le train', 'entre le train d\'atterrissage'] }),
  jeu('pret', 'Préparer le vaisseau au vol', 'vol', ['prêt au vol', 'démarre le vaisseau', 'prépare le vaisseau'], 'Vaisseau allumé.', (e) => v(e.vaisseau?.energie, (n) => n.centrales && n.moteurs)),
  jeu('tour', 'Appeler la tour', 'vol', ['appelle la tour', 'contacte la tour', 'demande l\'autorisation d\'atterrir', 'demande l\'autorisation de décoller', 'demande un hangar']),
  jeu('chargement', 'Demander le chargement', 'vol', ['demande le chargement', 'demande une zone de chargement']),
  jeu('amarrage', 'Demander l\'amarrage', 'vol', ['demande l\'amarrage', 'demande un amarrage']),
  jeu('vtol_activer', 'Activer le VTOL', 'vol', ['active le vtol', 'mode vertical', 'décollage vertical'], undefined, undefined, { entendus: ['active le vétol', 'active le stol', 'active l\'oftol'] }),
  jeu('vtol_couper', 'Couper le VTOL', 'vol', ['coupe le vtol', 'désactive le vtol', 'mode horizontal'], undefined, undefined, { entendus: ['coupe le vétol', 'désactive le vétol', 'désactive le stol'] }),
  jeu('decoupler', 'Vol découplé', 'vol', ['mode découplé', 'vol découplé', 'découple'], 'Découplé.', (e) => v(e.vol, (x) => x.decouple), { annonce: 'couple' }),
  jeu('coupler', 'Vol couplé', 'vol', ['mode couplé', 'vol couplé'], 'Couplé.', (e) => v(e.vol, (x) => !x.decouple), { annonce: 'couple' }),
  jeu('regulateur_activer', 'Activer le régulateur de vitesse', 'vol', ['active le régulateur', 'régulateur de vitesse', 'garde la vitesse'], 'Régulateur actif.', (e) => v(e.vol, (x) => x.croisiere)),
  jeu('regulateur_couper', 'Couper le régulateur de vitesse', 'vol', ['coupe le régulateur', 'désactive le régulateur'], 'Régulateur coupé.', (e) => v(e.vol, (x) => !x.croisiere)),
  jeu('limiteur_activer', 'Activer le limiteur de vitesse', 'vol', ['active le limiteur', 'limite la vitesse']),
  jeu('limiteur_couper', 'Couper le limiteur de vitesse', 'vol', ['coupe le limiteur', 'désactive le limiteur']),
  jeu('ailes_deployer', 'Déployer les ailes', 'vol', ['déploie les ailes', 'ouvre les ailes']),
  jeu('ailes_replier', 'Replier les ailes', 'vol', ['replie les ailes', 'ferme les ailes']),

  jeu('mode_nav', 'Mode navigation', 'modes', ['mode navigation', 'passe en navigation', 'passe en mode navigation'], 'Navigation.', (e) => v(e.vaisseau?.modeMaitre, (m) => m === 'nav'), { annonce: 'mode' }),
  jeu('mode_combat', 'Mode combat', 'modes', ['mode combat', 'passe en combat', 'passe en mode combat'], 'Combat.', (e) => v(e.vaisseau?.modeMaitre, (m) => m === 'scm'), { annonce: 'mode' }),
  jeu('mode_minage', 'Mode minage', 'modes', ['mode minage', 'passe en minage', 'passe en mode minage'], 'Minage.', (e) => v(e.operateur, (o) => o === 'minage'), { annonce: 'poste' }),
  jeu('mode_recyclage', 'Mode récupération', 'modes', ['mode récupération', 'mode recyclage', 'passe en mode récupération']),
  jeu('mode_scan', 'Mode scan', 'modes', ['mode scan', 'passe en mode scan']),
  jeu('mode_quantique', 'Mode quantique', 'modes', ['mode quantique', 'passe en mode quantique', 'prépare le saut']),
  jeu('scan', 'Lancer un scan', 'modes', ['lance un scan', 'scanne']),
  jeu('ping', 'Envoyer un ping', 'modes', ['envoie un ping', 'lance un ping']),

  jeu('boucliers_allumer', 'Allumer les boucliers', 'energie', ['allume les boucliers', 'active les boucliers', 'monte les boucliers'], 'Boucliers allumés.', (e) => v(e.vaisseau?.energie, (n) => n.generateursBoucliers)),
  jeu('boucliers_couper', 'Couper les boucliers', 'energie', ['coupe les boucliers', 'éteins les boucliers', 'désactive les boucliers'], 'Boucliers coupés.', (e) => v(e.vaisseau?.energie, (n) => !n.generateursBoucliers), { annonce: 'boucliers_coupes' }),
  jeu('moteurs_allumer', 'Allumer les moteurs', 'energie', ['allume les moteurs', 'active les moteurs', 'démarre les moteurs'], 'Moteurs allumés.', (e) => v(e.vaisseau?.energie, (n) => n.moteurs)),
  jeu('moteurs_couper', 'Couper les moteurs', 'energie', ['coupe les moteurs', 'éteins les moteurs'], 'Moteurs coupés.', (e) => v(e.vaisseau?.energie, (n) => !n.moteurs), { risque: 'En vol, le vaisseau tombe.' }),
  jeu('armes_allumer', 'Allumer les armes', 'energie', ['allume les armes', 'active les armes'], 'Armes allumées.', (e) => v(e.vaisseau?.energie, (n) => n.armes)),
  jeu('armes_couper', 'Couper les armes', 'energie', ['coupe les armes', 'éteins les armes', 'désactive les armes'], 'Armes coupées.', (e) => v(e.vaisseau?.energie, (n) => !n.armes)),
  jeu('energie_allumer', 'Tout allumer', 'energie', ['allume tout', 'mets le courant'], 'Tout est allumé.', (e) => v(e.vaisseau?.energie, (n) => n.centrales)),
  jeu('energie_couper', 'Tout couper', 'energie', ['coupe tout', 'éteins tout'], 'Tout est coupé.', (e) => v(e.vaisseau?.energie, (n) => !n.centrales), { risque: 'Coupe tout le vaisseau, même en vol.' }),
  jeu('phares_allumer', 'Allumer les phares', 'energie', ['allume les phares', 'allume les feux'], 'Phares allumés.', (e) => v(e.vaisseau, (x) => x.lumieres)),
  jeu('phares_couper', 'Éteindre les phares', 'energie', ['éteins les phares', 'éteins les feux', 'coupe les phares'], 'Phares éteints.', (e) => v(e.vaisseau, (x) => !x.lumieres)),

  jeu('portes_ouvrir', 'Ouvrir les portes', 'portes', ['ouvre les portes', 'ouvre la rampe', 'ouvre tout'], 'Portes ouvertes.', (e) => v(e.vaisseau?.portes, (x) => x.ouvertes)),
  jeu('portes_fermer', 'Fermer les portes', 'portes', ['ferme les portes', 'ferme la rampe', 'ferme tout'], 'Portes fermées.', (e) => v(e.vaisseau?.portes, (x) => !x.ouvertes)),
  jeu('portes_verrouiller', 'Verrouiller les portes', 'portes', ['verrouille les portes', 'verrouille le vaisseau'], 'Portes verrouillées.', (e) => v(e.vaisseau?.portes, (x) => x.verrouillees), { entendus: ['débrouille les portes'] }),
  jeu('portes_deverrouiller', 'Déverrouiller les portes', 'portes', ['déverrouille les portes', 'déverrouille le vaisseau'], 'Portes déverrouillées.', (e) => v(e.vaisseau?.portes, (x) => !x.verrouillees), { entendus: ['débrouille les portes'] }),

  jeu('lampe', 'Lampe torche', 'pied', ['lampe torche', 'allume la lampe', 'éteins la lampe']),
  jeu('visiere', 'Essuyer la visière', 'pied', ['essuie la visière', 'nettoie la visière']),
  jeu('mobiglas', 'Ouvrir le mobiGlas', 'pied', ['ouvre le mobiglas', 'mobiglas', 'ferme le mobiglas']),
  jeu('carte_jeu', 'Carte du jeu', 'pied', ['ouvre la carte du jeu', 'ouvre la carte stellaire', 'ouvre la carte']),
  jeu('casque', 'Mettre ou retirer le casque', 'pied', ['mets mon casque', 'retire mon casque', 'enlève mon casque'], undefined, undefined, { risque: 'Retirer le casque dans le vide est mortel.' }),
  jeu('geste_salut', 'Salut militaire', 'pied', ['salut militaire', 'fais le salut']),
  jeu('geste_coucou', 'Faire coucou', 'pied', ['fais coucou', 'fais un signe']),
  jeu('geste_danse', 'Danser', 'pied', ['danse', 'fais une danse']),
  jeu('geste_bravo', 'Applaudir', 'pied', ['applaudis', 'fais bravo']),
];

export const commandeVocale = (id: string) => COMMANDES.find((c) => c.id === id);
export const allumee = (c: CommandeVocale, choix: Record<string, boolean>) => choix[c.id] ?? !c.risque;
