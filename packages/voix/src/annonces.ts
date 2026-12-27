// Ce que le Copilote dit de lui-même, à partir de l'état en direct. Rien n'est inventé : sans la
// donnée du jeu, l'annonce se tait. Une annonce n'envoie jamais rien au jeu.
import { boucliersCoupes, classeLit, descendTropVite, NOMS_GRAVITES, NOMS_PARTIES, direSouci, noterPose, NOTES_POSE, oxygeneTombe, PALIERS_POSSIBLES, reserveAir, SuiviPaliers, trainOublie, type EtatDirect, type PointDepart, type Pose } from '@copilote/domaine';
import { duree, enLettres, montant, pourCent } from './nombres';
import type { Niveau, ReglagesVoix } from './reglages';

export interface Phrase { court: string; complet: string }
const p = (court: string, complet = court): Phrase => ({ court, complet });

export type GroupeAnnonce = 'danger' | 'vol' | 'poser' | 'trajet' | 'mission' | 'toi';
export const GROUPES_ANNONCES: { id: GroupeAnnonce; nom: string }[] = [
  { id: 'danger', nom: 'Dangers' }, { id: 'trajet', nom: 'Trajet et saut' }, { id: 'vol', nom: 'Vaisseau' }, { id: 'poser', nom: 'Décoller et se poser' }, { id: 'mission', nom: 'Mission et argent' }, { id: 'toi', nom: 'Toi' },
];

export interface Annonce {
  id: string;
  nom: string;
  groupe: GroupeAnnonce;
  /** Le niveau de bavardage à partir duquel elle se dit. */
  niveau: Niveau;
  /** Passe avant le reste, coupe la phrase en cours et se dit même au combat. */
  danger?: boolean;
  /** Ne vaut qu'à l'instant : passe devant les annonces calmes, sans attendre la pause, et se perd si un danger parle. */
  direct?: boolean;
  exemple: Phrase;
  /** Les autres phrases toutes faites de cette annonce, fabriquées d'avance comme l'exemple. */
  variantes?: Phrase[];
  /** Une situation : dite quand elle devient vraie, puis pas avant une minute (20 s pour un danger). */
  quand?: (e: EtatDirect, t: number) => Phrase | null;
  /** Un changement entre deux états. */
  passage?: (avant: EtatDirect, e: EtatDirect) => Phrase | null;
}

const memeVaisseau = (a: EtatDirect, b: EtatDirect) => !!a.vaisseau && !!b.vaisseau && a.vaisseau.classe === b.vaisseau.classe;
/** Seuils d'annonce : choix de l'app, pas des valeurs du jeu. */
const RESTE_INTERROMPU_S = 10;
const MOUVEMENT_MIN = 1000;
const lieuDe = (e: EtatDirect) => (e.lieu?.source === 'telemetrie' ? e.lieu.chemin.at(-1) ?? null : null);
const si = (vrai: boolean, phrase: () => Phrase) => (vrai ? phrase() : null);
/** Un texte du jeu, sans ses balises ni ses retours à la ligne. */
export const propre = (s: string) => s.replace(/<[^>]*>/g, ' ').replace(/\\n|\s+/g, ' ').trim().replace(/[.\s]+$/, '');

/** « , environ trente secondes » quand le temps restant est estimé. */
const environ = (s: number | null | undefined) => (s != null && s >= 5 ? `, environ ${duree(s)}` : '');
const enMinutes = (m: number | null | undefined) => (m ? ` d'ici ${duree(m * 60)}` : '');

const SAUT_PRET = p('Saut prêt.', 'Le moteur quantique est prêt, tu peux sauter.');

/** « Cinquante. » ou « Cinquante mètres. » */
export const phrasePalier = (m: number): Phrase => p(`${majuscule(enLettres(m))}.`, `${majuscule(enLettres(m))} mètres.`);
/** « En douceur. » puis, en phrases complètes, la mesure. */
export function phrasePose(x: Pose): Phrase {
  const n = NOTES_POSE[noterPose(x)].dire, dixiemes = Math.round(x.descenteMs * 10), entier = Math.floor(dixiemes / 10), reste = dixiemes % 10;
  const suite = x.coquePerdue >= 0.01 ? ' La coque a pris.' : x.rebonds ? ' Avec un rebond.' : '';
  return p(n, `${n} ${majuscule(enLettres(entier))}${reste ? ` virgule ${enLettres(reste)}` : ''} mètre${entier > 1 ? 's' : ''} par seconde.${suite}`);
}

/** Ce qui cloche avant de décoller, trois points au plus : au-delà, on ne retient rien. */
export function phraseDepart(soucis: PointDepart[]): Phrase {
  const m = soucis.slice(0, 3).map((x) => direSouci(x, pourCent)), reste = soucis.length - m.length;
  const dits = [...m, ...(reste > 0 ? [`${enLettres(reste)} autre${reste > 1 ? 's' : ''} point${reste > 1 ? 's' : ''}`] : [])];
  const suite = dits.length < 2 ? dits.join('') : `${dits.slice(0, -1).join(', ')} et ${dits.at(-1)}`;
  return p(`${majuscule(suite)}.`, `Avant de partir : ${suite}.`);
}

/** Les modes du poste de pilotage qui se disent. Pas « combat » ni « quantum » : l'annonce `mode` dit déjà « Combat » et « Navigation ». */
const POSTES: Record<string, Phrase> = {
  minage: p('Minage.', 'Mode minage.'), recuperation: p('Récupération.', 'Mode récupération.'), scan: p('Scan.', 'Mode scan.'),
  missiles: p('Missiles.', 'Mode missiles.'), ravitaillement: p('Ravitaillement.', 'Mode ravitaillement.'),
};
const RETOUR_VOL = p('Vol.', 'Mode vol.');
/** Le poste a changé sans que le joueur ait changé de siège. */
function phrasePoste(a: EtatDirect, e: EtatDirect): Phrase | null {
  if (!a.operateur || !e.operateur || a.operateur === e.operateur || a.contexte !== e.contexte) return null;
  if (POSTES[e.operateur]) return POSTES[e.operateur];
  // Sorti d'un de ces modes vers le vol ; si le mode du vaisseau change du même coup, son annonce suffit.
  return si(e.operateur === 'vol' && !!POSTES[a.operateur] && a.vaisseau?.modeMaitre === e.vaisseau?.modeMaitre, () => RETOUR_VOL);
}

export const ANNONCES: Annonce[] = [
  // Dangers
  { id: 'missile', nom: 'Missile en approche', groupe: 'danger', niveau: 'discret', danger: true, exemple: p('Missile !', 'Missile en approche !'), quand: (e) => si(e.alarmes?.misl === 'majeur', () => p('Missile !', 'Missile en approche !')) },
  { id: 'boucliers', nom: 'Boucliers tombés', groupe: 'danger', niveau: 'discret', danger: true, exemple: p('Boucliers tombés.', 'Les boucliers sont tombés.'),
    quand: (e) => si((e.vaisseau?.boucliers?.niveau ?? 1) < 0.05 && !boucliersCoupes(e.vaisseau), () => p('Boucliers tombés.', 'Les boucliers sont tombés.')) },
  { id: 'coque', nom: 'Coque sous 25 %', groupe: 'danger', niveau: 'discret', danger: true, exemple: p('Coque critique.', 'La coque est critique, dégage-toi.'), quand: (e) => si((e.vaisseau?.coque ?? 1) < 0.25, () => p('Coque critique.', 'La coque est critique, dégage-toi.')) },
  { id: 'surchauffe', nom: 'Refroidissement en alerte', groupe: 'danger', niveau: 'normal', danger: true, exemple: p('Surchauffe.', 'Le refroidissement est en alerte.'), quand: (e) => si(e.alarmes?.cool === 'majeur', () => p('Surchauffe.', 'Le refroidissement est en alerte.')) },
  { id: 'oxygene', nom: 'Oxygène sous 25 %', groupe: 'danger', niveau: 'discret', danger: true, exemple: p('Oxygène bas.', 'Il te reste peu d\'oxygène.'), quand: (e) => si((e.pied?.oxygene ?? 1) < 0.25, () => p('Oxygène bas.', `Il te reste peu d\'oxygène${environ(e.autonomie?.oxygeneS)}.`)) },
  { id: 'oxygene_baisse', nom: 'Oxygène qui se met à baisser', groupe: 'danger', niveau: 'discret', danger: true, exemple: p('Plus d\'air, quarante secondes.', 'Tu n\'as plus d\'air, il te reste environ quarante secondes.'),
    quand: (e) => si(oxygeneTombe(e) && (e.pied?.oxygene ?? 1) >= 0.25 && e.autonomie!.oxygeneS! >= 5, () => { const t = duree(e.autonomie!.oxygeneS!); return p(`Plus d'air, ${t}.`, `Tu n'as plus d'air, il te reste environ ${t}.`); }) },
  { id: 'reserve_air', nom: 'Réserve de la combinaison bientôt vide, d\'après tes sorties', groupe: 'danger', niveau: 'normal', exemple: p('Pense à rentrer.', 'Ta réserve d\'air est bientôt vide, pense à rentrer.'),
    quand: (e) => si(!!reserveAir(e.autonomie)?.bas && e.autonomie?.oxygeneS == null, () => p('Pense à rentrer.', 'Ta réserve d\'air est bientôt vide, pense à rentrer.')) },
  { id: 'sante', nom: 'Santé sous 30 %', groupe: 'danger', niveau: 'discret', danger: true, exemple: p('Santé basse.', 'Ta santé est basse, soigne-toi.'), quand: (e) => si((e.pied?.sante ?? 1) < 0.3, () => p('Santé basse.', 'Ta santé est basse, soigne-toi.')) },
  { id: 'blessure', nom: 'Blessure : partie touchée et gravité', groupe: 'danger', niveau: 'normal', danger: true, exemple: p('Blessure modérée, bras gauche.', 'Blessure modérée, bras gauche. Il te faut un lit de classe deux.'),
    passage: (a, e) => {
      const b = [...(e.blessures ?? [])].sort((x, y) => y.gravite - x.gravite).find((n) => !(a.blessures ?? []).some((o) => o.partie === n.partie && o.gravite >= n.gravite));
      if (!b) return null;
      const ou = NOMS_PARTIES[b.partie].toLowerCase();
      return p(`Blessure ${NOMS_GRAVITES[b.gravite]}, ${ou}.`, `Blessure ${NOMS_GRAVITES[b.gravite]}, ${ou}. Il te faut un lit de classe ${enLettres(classeLit(b))}.`);
    } },
  { id: 'hydrogene', nom: 'Hydrogène sous 15 %', groupe: 'danger', niveau: 'discret', danger: true, exemple: p('Carburant bas.', 'Il reste peu d\'hydrogène.'), quand: (e) => si((e.vol?.hydrogene ?? 1) < 0.15, () => p('Carburant bas.', 'Il reste peu d\'hydrogène.')) },
  { id: 'crime', nom: 'Indice de criminalité en hausse', groupe: 'danger', niveau: 'discret', exemple: p('Tu es recherché, niveau deux.', 'Ton indice de criminalité passe à deux.'),
    passage: (a, e) => si(!!a.lieu && !!e.lieu && e.lieu.crimeStat > a.lieu.crimeStat, () => p(`Tu es recherché, niveau ${enLettres(e.lieu!.crimeStat)}.`, `Ton indice de criminalité passe à ${enLettres(e.lieu!.crimeStat)}.`)) },
  // Trajet
  { id: 'saut_pret', nom: 'Moteur quantique prêt', groupe: 'trajet', niveau: 'normal', exemple: SAUT_PRET, quand: (e) => si(e.quantum?.etat === 'pret' && !!e.quantum.destination && (e.quantum.calibrage ?? 1) >= 1 && (e.quantum.armement ?? 1) >= 1, () => SAUT_PRET) },
  { id: 'saut_parti', nom: 'Départ du saut, avec la durée', groupe: 'trajet', niveau: 'normal', exemple: p('Saut, deux minutes.', 'C\'est parti pour Lorville, arrivée dans deux minutes.'),
    passage: (a, e) => si(!!a.quantum && a.quantum.etat !== 'voyage' && e.quantum?.etat === 'voyage', () => {
      const q = e.quantum!, t = q.etaS && q.etaS > 0 ? duree(q.etaS) : null;
      return p(t ? `Saut, ${t}.` : 'Saut.', `C'est parti${q.destination ? ` pour ${propre(q.destination)}` : ''}${t ? `, arrivée dans ${t}` : ''}.`);
    }) },
  { id: 'saut_bientot', nom: 'Arrivée dans 30 secondes', groupe: 'trajet', niveau: 'bavard', exemple: p('Trente secondes.', 'Arrivée dans trente secondes.'),
    passage: (a, e) => si(a.quantum?.etat === 'voyage' && e.quantum?.etat === 'voyage' && (a.quantum.etaS ?? 0) > 30 && (e.quantum.etaS ?? 99) <= 30 && (e.quantum.etaS ?? 0) > 20, () => p('Trente secondes.', 'Arrivée dans trente secondes.')) },
  { id: 'saut_arrive', nom: 'Arrivée du saut', groupe: 'trajet', niveau: 'normal', exemple: p('Arrivée.', 'Arrivée à Lorville.'),
    passage: (a, e) => si(a.quantum?.etat === 'voyage' && !!e.quantum && e.quantum.etat !== 'voyage' && memeVaisseau(a, e), () => (a.quantum!.etaS ?? 0) > RESTE_INTERROMPU_S
      ? p('Saut interrompu !', 'Le saut a été interrompu, reste sur tes gardes.') : p('Arrivée.', a.quantum!.destination ? `Arrivée : ${propre(a.quantum!.destination)}.` : 'Arrivée.')) },
  { id: 'quantum_bas', nom: 'Carburant quantique sous 20 %', groupe: 'trajet', niveau: 'normal', exemple: p('Carburant quantique bas.', 'Il reste peu de carburant quantique, pense au plein.'), quand: (e) => si((e.vol?.quantumCarburant ?? 1) < 0.2, () => p('Carburant quantique bas.', 'Il reste peu de carburant quantique, pense au plein.')) },
  { id: 'armistice', nom: 'Zone d\'armistice, entrée et sortie', groupe: 'trajet', niveau: 'normal', exemple: p('Fin d\'armistice.', 'Tu quittes la zone d\'armistice, les armes sont permises.'),
    passage: (a, e) => (!a.lieu || !e.lieu || a.lieu.armistice === e.lieu.armistice ? null : e.lieu.armistice ? p('Armistice.', 'Tu entres en zone d\'armistice.') : p('Fin d\'armistice.', 'Tu quittes la zone d\'armistice, les armes sont permises.')) },
  { id: 'lieu', nom: 'Nouveau lieu', groupe: 'trajet', niveau: 'bavard', exemple: p('Lorville.', 'Tu es à Lorville.'),
    passage: (a, e) => { const n = lieuDe(e), v = lieuDe(a); return si(!!n && !!v && n !== v && e.quantum?.etat !== 'voyage', () => p(`${propre(n!)}.`, `Lieu : ${propre(n!)}.`)); } },
  // Vaisseau
  { id: 'pose', nom: 'Posé, décollé', groupe: 'vol', niveau: 'normal', exemple: p('Posé.', 'Le vaisseau est posé.'),
    passage: (a, e) => (!memeVaisseau(a, e) || !a.vol || !e.vol || a.vol.atterri === e.vol.atterri ? null : e.vol.atterri ? p('Posé.', 'Le vaisseau est posé.') : p('Décollage.', 'On a décollé.')) },
  { id: 'train', nom: 'Train sorti ou rentré', groupe: 'vol', niveau: 'bavard', exemple: p('Train sorti.', 'Le train d\'atterrissage est sorti.'),
    passage: (a, e) => (!memeVaisseau(a, e) || !a.vol?.train || !e.vol?.train || a.vol.train === e.vol.train ? null : e.vol.train === 'sorti' ? p('Train sorti.', 'Le train d\'atterrissage est sorti.') : e.vol.train === 'rentre' ? p('Train rentré.', 'Le train d\'atterrissage est rentré.') : null) },
  { id: 'mode', nom: 'Mode navigation ou combat', groupe: 'vol', niveau: 'bavard', exemple: p('Navigation.', 'Mode navigation.'),
    passage: (a, e) => { const m = e.vaisseau?.modeMaitre; return si(memeVaisseau(a, e) && !!m && !!a.vaisseau!.modeMaitre && m !== a.vaisseau!.modeMaitre, () => (m === 'nav' ? p('Navigation.', 'Mode navigation.') : m === 'scm' ? p('Combat.', 'Mode combat.') : p('Furtif.', 'Mode furtif.'))); } },
  { id: 'poste', nom: 'Mode minage, récupération, scan, missiles, et retour au vol', groupe: 'vol', niveau: 'bavard', exemple: POSTES.minage, variantes: [...Object.values(POSTES).slice(1), RETOUR_VOL], passage: phrasePoste },
  { id: 'couple', nom: 'Vol couplé ou découplé', groupe: 'vol', niveau: 'bavard', exemple: p('Découplé.', 'Vol découplé.'),
    passage: (a, e) => (!memeVaisseau(a, e) || !a.vol || !e.vol || a.vol.decouple === e.vol.decouple ? null : e.vol.decouple ? p('Découplé.', 'Vol découplé.') : p('Couplé.', 'Vol couplé.')) },
  { id: 'portes', nom: 'Portes ouvertes en vol', groupe: 'vol', niveau: 'normal', exemple: p('Portes ouvertes.', 'Attention, les portes sont ouvertes en vol.'), quand: (e) => si(!!e.vaisseau?.portes?.ouvertes && !!e.vol && !e.vol.atterri && e.contexte === 'pilote', () => p('Portes ouvertes.', 'Attention, les portes sont ouvertes en vol.')) },
  { id: 'boucliers_coupes', nom: 'Boucliers éteints en vol', groupe: 'vol', niveau: 'normal', exemple: p('Boucliers éteints.', 'Tu voles boucliers éteints.'), quand: (e) => si(boucliersCoupes(e.vaisseau) && !!e.vol && !e.vol.atterri && e.vaisseau?.modeMaitre !== 'nav' && e.contexte === 'pilote', () => p('Boucliers éteints.', 'Tu voles boucliers éteints.')) },
  // Décoller et se poser
  { id: 'hauteur', nom: 'Hauteur, train sorti', groupe: 'poser', niveau: 'normal', direct: true, exemple: phrasePalier(50), variantes: PALIERS_POSSIBLES.map(phrasePalier) },
  { id: 'trop_vite', nom: 'Descente trop rapide', groupe: 'poser', niveau: 'discret', danger: true, exemple: p('Trop vite !', 'Tu descends trop vite, freine !'), quand: (e) => si(descendTropVite(e), () => p('Trop vite !', 'Tu descends trop vite, freine !')) },
  { id: 'train_oublie', nom: 'Train rentré près du sol', groupe: 'poser', niveau: 'discret', danger: true, exemple: p('Sors le train !', 'Le train est rentré, sors-le avant de te poser.'), quand: (e) => si(trainOublie(e), () => p('Sors le train !', 'Le train est rentré, sors-le avant de te poser.')) },
  { id: 'douceur', nom: 'Douceur du posé', groupe: 'poser', niveau: 'normal', exemple: phrasePose({ descenteMs: 0.8, deriveMs: 0, rebonds: 0, coquePerdue: 0, le: 0, nom: '', classe: '', reposM: null }),
    variantes: Object.values(NOTES_POSE).map((n) => p(n.dire)),
    passage: (a, e) => si(!!e.dernierPose && e.dernierPose.le !== a.dernierPose?.le, () => phrasePose(e.dernierPose!)) },
  // Mission et argent
  { id: 'contrat', nom: 'Contrat accepté', groupe: 'mission', niveau: 'bavard', exemple: p('Contrat accepté.', 'Contrat accepté : livraison à Baijini.'),
    passage: (a, e) => { const n = e.contrats.filter((c) => c.titre && !a.contrats.some((x) => x.missionId === c.missionId && x.titre)); return si(n.length === 1, () => p('Contrat accepté.', `Contrat accepté : ${propre(n[0].titre!)}.`)); } },
  { id: 'objectif', nom: 'Nouvel objectif de la mission suivie', groupe: 'mission', niveau: 'normal', exemple: p('Nouvel objectif.', 'Nouvel objectif : retrouve la cargaison.'),
    passage: (a, e) => si(!!e.mission?.objectif && a.mission?.titre === e.mission.titre && !!a.mission.objectif && a.mission.objectif !== e.mission.objectif, () => p('Nouvel objectif.', `Nouvel objectif : ${propre(e.mission!.objectif!)}.`)) },
  { id: 'echeance', nom: 'Mission à finir dans 10 minutes', groupe: 'mission', niveau: 'normal', exemple: p('Dix minutes pour la mission.', 'Il reste dix minutes pour finir la mission.'),
    quand: (e, t) => { const r = e.mission?.finLe ? (e.mission.finLe - t) / 1000 : Infinity; return si(r > 0 && r < 600, () => p(`${majuscule(duree(r))} pour la mission.`, `Il reste ${duree(r)} pour finir la mission.`)); } },
  { id: 'argent', nom: 'Argent reçu ou dépensé', groupe: 'mission', niveau: 'bavard', exemple: p('Plus quarante-cinq mille.', 'Tu reçois quarante-cinq mille.'),
    passage: (a, e) => { const d = a.solde && e.solde ? e.solde.aUEC - a.solde.aUEC : 0; return si(Math.abs(d) >= MOUVEMENT_MIN, () => p(`${d > 0 ? 'Plus' : 'Moins'} ${montant(d)}.`, `Tu ${d > 0 ? 'reçois' : 'dépenses'} ${montant(d)}.`)); } },
  // Toi
  { id: 'soif', nom: 'Soif', groupe: 'toi', niveau: 'normal', exemple: p('Pense à boire.', 'Tu as soif, pense à boire.'), quand: (e) => si((e.pied?.soif ?? 1) < 0.2, () => p('Pense à boire.', `Tu as soif, pense à boire${enMinutes(e.autonomie?.soifMin)}.`)) },
  { id: 'faim', nom: 'Faim', groupe: 'toi', niveau: 'normal', exemple: p('Pense à manger.', 'Tu as faim, pense à manger.'), quand: (e) => si((e.pied?.faim ?? 1) < 0.2, () => p('Pense à manger.', `Tu as faim, pense à manger${enMinutes(e.autonomie?.faimMin)}.`)) },
];

export function majuscule(s: string) { return s.charAt(0).toUpperCase() + s.slice(1); }

/** Annonces calculées ailleurs dans l'app (tenue portée, minuteurs) : mêmes réglages que les autres. */
export type FicheAnnonce = Omit<Annonce, 'quand' | 'passage'>;
export const ANNONCES_APP: FicheAnnonce[] = [
  { id: 'depart', nom: 'Oubli avant de décoller', groupe: 'poser', niveau: 'normal', exemple: p('Portes ouvertes.', 'Avant de partir : portes ouvertes.') },
  { id: 'tenue', nom: 'Trop chaud, trop froid ou irradié pour ta tenue', groupe: 'danger', niveau: 'discret', danger: true, exemple: p('Ta tenue ne tient pas ici.', 'Attention, ta tenue ne tient pas ici.') },
  { id: 'tenue_avant', nom: 'Destination trop hostile pour ta tenue', groupe: 'danger', niveau: 'discret', exemple: p('Tenue trop légère pour là-bas.', 'Ta tenue risque de ne pas suffire là-bas.') },
  { id: 'minuteur', nom: 'Fin d\'un minuteur', groupe: 'toi', niveau: 'discret', exemple: p('Raffinage terminé.') },
  { id: 'danger_route', nom: 'Danger signalé sur ta route', groupe: 'danger', niveau: 'discret', danger: true, exemple: p('Danger signalé sur ta route.') },
  { id: 'bug_connu', nom: 'Bug connu du jeu qui te concerne', groupe: 'toi', niveau: 'normal', exemple: p('Dans le tram de Lorville, reste loin des portes.') },
  { id: 'repere', nom: 'Distance au repère suivi, après /showlocation', groupe: 'trajet', niveau: 'discret', exemple: p('Douze kilomètres, trente degrés à droite.') },
  { id: 'position', nom: 'Position lue, après /showlocation', groupe: 'trajet', niveau: 'normal', exemple: p('Position lue.') },
];
export const TOUTES_ANNONCES: FicheAnnonce[] = [...ANNONCES, ...ANNONCES_APP];
/** Les phrases qui ne changent jamais : à fabriquer d'avance et à garder. */
export const phrasesToutesFaites = (a: FicheAnnonce): Phrase[] => [a.exemple, ...(a.variantes ?? [])];
export const fiche = (id: string) => TOUTES_ANNONCES.find((a) => a.id === id);

const RANG: Record<Niveau, number> = { discret: 0, normal: 1, bavard: 2 };
/** Ce que l'ordinateur de bord du vaisseau dit déjà : identifiants d'annonces, lus dans le paquet du patch. */
export type Doublons = ReadonlySet<string>;
const AUCUN_DOUBLON: Doublons = new Set();
/** L'annonce se tait parce que le vaisseau la dit déjà. */
export const laisseAuVaisseau = (id: string, r: Pick<ReglagesVoix, 'laisserParlerVaisseau'>, doublons: Doublons) => r.laisserParlerVaisseau && doublons.has(id);
/** Cette annonce se dit-elle, avec ces réglages ? Un choix à la main passe avant tout le reste. */
export const seDit = (a: Pick<Annonce, 'id' | 'niveau'>, r: Pick<ReglagesVoix, 'choix' | 'niveau' | 'laisserParlerVaisseau'>, doublons: Doublons = AUCUN_DOUBLON) =>
  r.choix[a.id] ?? (RANG[a.niveau] <= RANG[r.niveau] && !laisseAuVaisseau(a.id, r, doublons));

export interface Dite { id: string; danger: boolean; direct: boolean; phrase: Phrase }
type Reglages = Pick<ReglagesVoix, 'choix' | 'niveau' | 'laisserParlerVaisseau' | 'ecart' | 'calmeEnCombat' | 'paliers'>;

/** Le jeu tourne et le personnage est là : ni au menu, ni pendant un chargement. */
export const enJeu = (e: Pick<EtatDirect, 'contexte' | 'menuOuvert'>) => e.contexte !== null && !e.menuOuvert;

export const REPIT_DANGER_MS = 20_000;
export const REPIT_MS = 60_000;
const DUREE_COMBAT_MS = 15_000;
/** Le temps qu'une phrase de danger se dise en entier. */
const DUREE_DANGER_MS = 2500;

/** Suit l'état du jeu et rend ce qu'il y a à dire. Garde la mémoire de ce qui a déjà été dit. */
export class Veilleur {
  private avant: EtatDirect | null = null;
  private actives = new Set<string>();
  private derniere = new Map<string, number>();
  private muettes = new Map<string, number>();
  private combatJusqua = 0;
  private derniereCalme = -Infinity;
  private dernierDanger = -Infinity;
  private paliers = new SuiviPaliers();
  private doublons = AUCUN_DOUBLON;

  /** Le joueur vient de le demander à la voix : la réponse suffit, l'annonce se tait un moment. */
  taire(id: string, jusqua: number) { this.muettes.set(id, jusqua); }

  /** `e` : une copie figée de l'état, car l'app modifie le sien sur place d'une trame à l'autre. */
  relever(e: EtatDirect, t: number, r: Reglages, autres: { id: string; vrai: boolean; phrase?: Phrase }[] = [], doublons: Doublons = AUCUN_DOUBLON): Dite[] {
    this.doublons = doublons;
    if (!enJeu(e)) {
      this.avant = null;
      this.actives.clear();
      return [];
    }
    if (enCombat(e)) this.combatJusqua = t + DUREE_COMBAT_MS;
    const dites: Dite[] = [];
    for (const a of ANNONCES) {
      let phrase = a.passage && this.avant ? a.passage(this.avant, e) : null;
      if (a.quand) phrase = this.front(a.id, a.quand(e, t), t, !!a.danger);
      if (phrase) this.garder(dites, a, phrase, t, r);
    }
    for (const { id, vrai, phrase: dite } of autres) {
      const a = fiche(id);
      const phrase = a && this.front(id, vrai ? dite ?? a.exemple : null, t, !!a.danger);
      if (a && phrase) this.garder(dites, a, phrase, t, r);
    }
    const palier = this.paliers.relever(e, r.paliers);
    if (palier !== null) this.garder(dites, fiche('hauteur')!, phrasePalier(palier), t, r);
    this.avant = e;
    return dites;
  }

  /** Une situation se dit quand elle commence, pas à chaque trame ni à chaque hésitation autour du seuil. */
  private front(id: string, phrase: Phrase | null, t: number, danger: boolean): Phrase | null {
    if (!phrase) { this.actives.delete(id); return null; }
    if (this.actives.has(id)) return null;
    this.actives.add(id);
    if (t - (this.derniere.get(id) ?? -Infinity) < (danger ? REPIT_DANGER_MS : REPIT_MS)) return null;
    this.derniere.set(id, t);
    return phrase;
  }

  private garder(dites: Dite[], a: FicheAnnonce, phrase: Phrase, t: number, r: Reglages) {
    if (!seDit(a, r, this.doublons) || (this.muettes.get(a.id) ?? 0) > t) return;
    if (a.danger) this.dernierDanger = t;
    else if (a.direct) { if (t - this.dernierDanger < DUREE_DANGER_MS) return; }
    else {
      if (r.calmeEnCombat && t < this.combatJusqua) return;
      if (t - this.derniereCalme < r.ecart * 1000) return;
      this.derniereCalme = t;
    }
    dites.push({ id: a.id, danger: !!a.danger, direct: !!a.direct, phrase });
  }
}

/** Missile, impact, ou boucliers entamés en vol. */
export const enCombat = (e: EtatDirect) =>
  e.alarmes?.misl === 'majeur' || e.alarmes?.hit === 'majeur' || e.alarmes?.hit === 'mineur' || (!!e.vol && !e.vol.atterri && (e.vaisseau?.boucliers?.niveau ?? 1) < 0.9 && !boucliersCoupes(e.vaisseau));
