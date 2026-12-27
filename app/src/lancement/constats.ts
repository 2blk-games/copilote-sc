// Ce que l'app conclut de l'état lu sur le PC. Rien n'est lu ni écrit ici : tout se teste.
import type { EtatGremlin, EtatHidHide, EtatJeu, InfoDossierJeu, Manette, ProfilGremlin } from '../lib/api';
import type { Constat } from './sequence';

const s = (n: number) => (n > 1 ? 's' : '');
const normal = (p: string) => p.replaceAll('/', '\\').toLowerCase();
/** Windows ignore la casse, et Joystick Gremlin écrit parfois ses chemins avec des barres obliques. */
export const memeChemin = (a?: string | null, b?: string | null) => !!a && !!b && normal(a) === normal(b);
export const nomFichier = (p: string) => p.split(/[\\/]/).at(-1)!.replace(/\.xml$/i, '');
export const profilChoisi = (g: EtatGremlin): ProfilGremlin | null => g.profils.find((p) => memeChemin(p.chemin, g.choisi)) ?? null;

const THRUSTMASTER = 'VID_044F';
/** Les sticks à cacher : le choix du joueur, sinon ceux que lit le profil, sinon les Thrustmaster. */
export function sticksACacher(h: EtatHidHide, profil: ProfilGremlin | null, choix: string[] | null | undefined): string[] {
  if (choix) return choix;
  const vrais = h.appareils.filter((a) => !a.vjoy);
  const noms = (profil?.sticks ?? []).map((n) => n.trim().toLowerCase());
  const duProfil = vrais.filter((a) => noms.includes(a.nom.trim().toLowerCase()));
  return [...new Set((duProfil.length ? duProfil : vrais.filter((a) => a.cle.startsWith(THRUSTMASTER))).map((a) => a.cle))];
}

/** `branches` : noms des sticks branchés (null : pas su). `attendus` : ceux dont le profil se sert.
 *  Un stick qui manque se signale sans arrêter la préparation ; aucun stick du tout l'arrête. */
export function constatSticks(branches: string[] | null, attendus: string[]): Constat {
  const vus = branches?.length ?? null;
  if (vus === null) return { statut: 'attention', resume: 'Impossible de compter les sticks ici' };
  if (vus === 0 && !attendus.length) return { statut: 'absent', resume: 'Aucun stick : clavier et souris' };
  if (!vus) return { statut: 'probleme', resume: 'Aucun stick branché', detail: 'Branche tes sticks, si possible sur les mêmes prises USB, puis vérifie de nouveau.' };
  const manquants = sticksManquants(branches!, attendus);
  if (manquants.length) return {
    statut: 'attention', resume: `${vus} stick${s(vus)} branché${s(vus)}, ton profil en utilise ${attendus.length}`,
    detail: `Pas trouvé${s(manquants.length)} : ${manquants.join(', ')}. Si tu t'en sers, rebranche-le puis vérifie de nouveau. Sinon, dis-le une fois et l'app n'en parlera plus.`,
  };
  return { statut: 'pret', resume: `${vus} stick${s(vus)} branché${s(vus)}` };
}

/** Les sticks du profil qui ne sont pas là. Les noms donnés par HidHide et par Gremlin peuvent différer :
 *  s'il y a assez de sticks branchés, rien ne manque ; si aucun nom ne correspond, on ne sait pas lequel manque. */
export function sticksManquants(branches: string[], attendus: string[]): string[] {
  if (branches.length >= attendus.length) return [];
  const vus = branches.map((n) => n.trim().toLowerCase());
  return attendus.filter((n) => !vus.includes(n.trim().toLowerCase()));
}

/** Tout est déjà caché et un autre Joystick Gremlin est autorisé : seul le programme a changé de place. */
export function suitDansHidHide(h: EtatHidHide, g: EtatGremlin, cles: string[]): boolean {
  const choisis = h.appareils.filter((a) => !a.vjoy && cles.includes(a.cle));
  return h.installe && !h.erreur && !h.inverse && h.actif && !!g.exe && choisis.length > 0 && choisis.every((a) => a.cache)
    && !h.applis.some((a) => memeChemin(a, g.exe)) && h.applis.some((a) => /[\\/]joystick_gremlin\.exe$/i.test(a));
}

export function constatHidHide(h: EtatHidHide, g: EtatGremlin, cles: string[]): Constat {
  if (!h.installe) return { statut: 'absent', resume: 'HidHide n\'est pas installé', detail: 'Sans lui, le jeu voit tes sticks en double : les vrais, et les vJoy remplis par Joystick Gremlin.' };
  if (h.erreur) return { statut: 'attention', resume: 'HidHide ne répond pas', detail: h.erreur };
  if (h.inverse) return { statut: 'attention', resume: 'HidHide est en mode inversé', detail: 'Dans la fenêtre de HidHide, décoche « Inverse application cloak » : l\'app ne touche pas à ce mode.' };
  const choisis = h.appareils.filter((a) => !a.vjoy && cles.includes(a.cle));
  if (!g.exe) return { statut: 'attention', resume: 'Joystick Gremlin d\'abord', detail: 'Cacher les sticks sans autoriser Joystick Gremlin les rendrait muets partout. Règle l\'étape Joystick Gremlin, puis reviens ici.' };
  if (!choisis.length) return { statut: 'attention', resume: 'Aucun stick choisi', detail: 'Coche les sticks à cacher au jeu.' };
  const n = choisis.length;
  const gremlinVoit = h.applis.some((a) => memeChemin(a, g.exe));
  if (suitDansHidHide(h, g, cles)) return {
    statut: 'a_faire', resume: 'Nouveau Joystick Gremlin à autoriser',
    detail: 'C\'est normal après un changement de version : le nouveau programme est dans un autre dossier, et HidHide n\'autorise encore que l\'ancien. « Régler cette étape » l\'autorise, sans toucher au reste.',
  };
  if (!h.actif || !gremlinVoit || choisis.some((a) => !a.cache)) return {
    statut: 'a_faire',
    resume: h.actif && !gremlinVoit ? 'Joystick Gremlin n\'est pas autorisé à voir les sticks' : `Le jeu voit encore ${n > 1 ? 'tes vrais sticks' : 'ton vrai stick'}`,
  };
  if (choisis.some((a) => a.visible)) return {
    statut: 'attention', resume: 'Cachés dans HidHide, mais encore visibles pour les autres programmes',
    detail: 'Débranche puis rebranche les sticks. Si rien ne change, redémarre le PC : le pilote de HidHide ne s\'applique pas encore à eux.',
  };
  return { statut: 'pret', resume: n > 1 ? `Tes ${n} sticks sont cachés au jeu` : 'Ton stick est caché au jeu' };
}

export function constatGremlin(g: EtatGremlin, aRelancer: boolean): Constat {
  if (!g.exe) return g.profils.length
    ? { statut: 'probleme', resume: 'Programme introuvable', detail: 'Montre-moi où est joystick_gremlin.exe : l\'app le retient.' }
    : { statut: 'absent', resume: 'Joystick Gremlin n\'est pas installé' };
  if (!g.choisi) return { statut: 'probleme', resume: 'Choisis un profil', detail: 'Aucun profil Joystick Gremlin n\'a encore été ouvert sur ce PC.' };
  const nom = nomFichier(g.choisi);
  if (!g.lance) return { statut: 'a_faire', resume: `Fermé, à ouvrir avec « ${nom} »` };
  if (!memeChemin(g.charge, g.choisi)) return { statut: 'a_faire', resume: `Ouvert avec « ${g.charge ? nomFichier(g.charge) : 'un autre profil'} » au lieu de « ${nom} »` };
  if (aRelancer) return { statut: 'a_faire', resume: 'À rouvrir avec le profil actif' };
  return { statut: 'pret', resume: `Ouvert avec « ${nom} »` };
}

/** `attendus` : le nombre de vJoy que le jeu connaît. `bouges` : ceux qui ont réagi pendant l'essai.
 *  `gremlinFerme` : rien ne remplit les vJoy. « Prêt » seulement quand un geste est arrivé jusqu'au vJoy. */
export function constatEssai(m: Manette[], attendus: number, bouges: number, gremlinFerme = false): Constat {
  const vjoy = m.filter((x) => x.vjoy).length;
  if (!vjoy) return attendus ? { statut: 'attention', resume: 'Windows ne montre aucun vJoy', detail: 'Ouvre « Configure vJoy » et vérifie que les appareils 1 et 2 sont activés.' } : { statut: 'absent', resume: 'Pas de vJoy sur ce PC' };
  if (vjoy < attendus) return { statut: 'attention', resume: `${vjoy} vJoy visible${s(vjoy)}, le jeu en attend ${attendus}`, detail: 'Ouvre « Configure vJoy » et active l\'appareil manquant.' };
  if (gremlinFerme) return { statut: 'attention', resume: 'Joystick Gremlin est fermé : le jeu ne recevrait rien', detail: 'Règle d\'abord l\'étape Joystick Gremlin, puis bouge tes sticks ici.' };
  if (bouges >= Math.max(1, attendus)) return { statut: 'pret', resume: bouges > 1 ? `Les ${bouges} sticks répondent` : 'Le stick répond' };
  return { statut: 'attention', resume: bouges ? `${bouges} stick${s(bouges)} sur ${attendus} répond${bouges > 1 ? 'ent' : ''} : bouge l'autre` : 'Bouge tes sticks pour confirmer' };
}

export function constatCommandes(lues: boolean, vjoys: number, attendus: number, problemes: number): Constat {
  if (!lues) return { statut: 'attention', resume: 'Commandes du jeu non lues', detail: 'Lance le jeu une fois, ou vérifie le dossier du jeu dans Paramètres.' };
  if (vjoys < attendus) return { statut: 'attention', resume: `Le jeu connaît ${vjoys} vJoy sur ${attendus}`, detail: 'Charge ton profil de commandes dans le jeu : Options, commandes, Profils de contrôle.' };
  if (problemes) return { statut: 'attention', resume: `${problemes} point${s(problemes)} à voir dans tes commandes` };
  return { statut: 'pret', resume: 'Tes boutons mènent aux bonnes actions' };
}

export const TELEMETRIE_COUPEE = 'La télémétrie du jeu est coupée';
/** `info` : null si aucun dossier du jeu n'est choisi. `voulue` : le joueur veut la télémétrie. */
export function constatLien(info: InfoDossierJeu | null, voulue: boolean): Constat {
  if (!info?.valide) return { statut: 'attention', resume: 'Dossier du jeu à choisir', detail: 'Sans lui, le Copilote ne peut pas suivre ta partie.' };
  if (!voulue) return { statut: 'pret', resume: 'Journal du jeu seul, télémétrie coupée dans tes réglages' };
  // Le mot de passe est créé par le jeu quand la télémétrie est activée dans ses options.
  if ((info.telemetrieUserCfg || info.motDePasseTrouve) && !info.actionsAutorisees) return {
    statut: 'attention', resume: 'Le jeu refuse les actions du Copilote',
    detail: 'Tu vois tout, mais tes boutons (énergie, feux, train) resteront gris. Dans le jeu : Options › Comms, FOIP, VR & Head Tracking, tout en bas, active « Game Telemetry Actions ».',
  };
  if (info.telemetrieUserCfg || info.motDePasseTrouve) return { statut: 'pret', resume: `Dossier et télémétrie trouvés${info.version ? `, jeu ${info.version}` : ''}` };
  return { statut: 'attention', resume: TELEMETRIE_COUPEE, detail: 'Sans elle, le Copilote lit seulement le journal du jeu : pas de position exacte, de solde ni d\'état du vaisseau. Tu peux l\'allumer d\'un clic (une ligne ajoutée à user.cfg, avec une copie de l\'ancien fichier), dans les options du jeu, ou jouer sans.' };
}

export function constatJeu(j: EtatJeu, aRelancer: boolean): Constat {
  if (j.lance) return aRelancer
    ? { statut: 'attention', resume: 'Le jeu tournait déjà : relance-le', detail: 'Il a ouvert tes sticks avant qu\'ils soient cachés. Il faut le quitter puis le relancer.' }
    : { statut: 'pret', resume: 'Star Citizen est ouvert' };
  if (j.lanceurVisible) return { statut: 'pret', resume: 'Lanceur ouvert : clique sur « Launch Game »', detail: 'Si une mise à jour du jeu attend, le lanceur la propose à la place : laisse-la finir d\'abord.' };
  if (!j.lanceur) return { statut: 'probleme', resume: 'Lanceur RSI introuvable', detail: 'Montre-moi où est « RSI Launcher.exe » : l\'app le retient.' };
  if (j.lanceurOuvert) return { statut: 'a_faire', resume: 'Lanceur RSI ouvert sans fenêtre : à rouvrir', detail: 'S\'il est en train de se mettre à jour, sa fenêtre revient à la fin.' };
  return { statut: 'a_faire', resume: 'Lanceur RSI fermé' };
}

/** Suit les axes et les boutons pour dire quels vJoy ont bougé depuis le début de l'essai.
 *  Quand Gremlin active un profil, les axes sautent d'un coup à leur position : ce saut ne compte pas,
 *  il faut un vrai geste, vu sur plusieurs lectures. */
export class Mouvements {
  #suivis = new Map<number, { avant: Manette; min: number[]; max: number[]; changements: number; boutons: number }>();
  bouges = new Set<number>();
  lire(manettes: Manette[]) {
    for (const m of manettes) {
      if (!m.vjoy) continue;
      const d = this.#suivis.get(m.index);
      if (!d) { this.#suivis.set(m.index, { avant: m, min: [...m.axes], max: [...m.axes], changements: 0, boutons: 0 }); continue; }
      if (m.axes.some((a, i) => Math.abs(a - d.avant.axes[i]) > 300)) d.changements++;
      if (m.boutons !== d.avant.boutons) d.boutons++;
      d.min = d.min.map((v, i) => Math.min(v, m.axes[i]));
      d.max = d.max.map((v, i) => Math.max(v, m.axes[i]));
      d.avant = m;
      // Un cinquième de la course : au-delà du bruit d'un axe au repos.
      if (d.boutons >= 4 || (d.changements >= 4 && d.max.some((v, i) => v - d.min[i] > 13_000))) this.bouges.add(m.index);
    }
    return this.bouges.size;
  }
}
