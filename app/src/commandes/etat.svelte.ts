// L'état de l'écran Commandes : fichiers lus sur le PC, montage des sticks, filtre, sélection et
// modifications en attente. Rien n'est écrit tant que le joueur n'a pas demandé le profil.
import {
  CONTEXTES, SOLR2, ajouterModifications, clePartie, contexteDe, croiser, diagnostiquer, fabriquerProfil, lireCommandes, lireGremlin, modeAffiche, modifier, monter, nommerProfils,
  chercher, nomAction, MODE_DIRECT,
  type Affectation, type Constat, type Controle, type Cote, type Emission, type FichierCommandes, type Fonction, type Modification, type Montage, type Partie, type Source, type Tableau,
} from '@copilote/commandes';
import { api, type EtatCommandes } from '../lib/api';
import { paquetCommandes as paquet } from '../lib/commandes';

const CLE_REF = 'copilote.commandes.profilReference';
const ORDRE_FACONS = ['appui', 'bref', 'tenu', 'maintien', 'double'];

export interface Selection { cote: Cote; controle: string }
/** Une action qu'on est en train de déplacer : le prochain bouton cliqué la reçoit. */
export interface Pose { carte: string; action: string; nom: string; activation?: string; multiTap?: number }

class EcranCommandes {
  brut = $state<EtatCommandes | null>(null);
  charge = $state(false);
  erreurs = $state<string[]>([]);
  actuel = $state.raw<FichierCommandes | null>(null);
  profils = $state.raw<FichierCommandes[]>([]);
  montage = $state.raw<Montage>(monter(null));

  contexte = $state('vol');
  mode = $state(MODE_DIRECT);
  q = $state('');
  /** Montrer aussi les commandes sans action dans la situation affichée. */
  libres = $state(false);
  /** Les sticks montrés : les deux, ou un seul en grand. */
  sticks = $state<'deux' | Cote>('deux');
  selection = $state<Selection | null>(null);
  survol = $state<Selection | null>(null);
  pose = $state<Pose | null>(null);
  volet = $state<'controles' | 'modifs' | null>(null);
  modifs = $state<Modification[]>([]);
  reference = $state<string | null>(localStorage.getItem(CLE_REF));
  /** Chemin du dernier profil écrit, pour dire au joueur quoi charger. */
  ecrit = $state<{ nom: string; chemin: string } | null>(null);
  erreurEcriture = $state<string | null>(null);

  /** Les commandes telles qu'elles seront avec les modifications en attente. */
  liaisons = $derived(this.actuel ? modifier(this.actuel.liaisons, this.modifs) : []);
  tableau = $derived<Tableau>(croiser(this.montage, this.liaisons, paquet));
  profilReference = $derived(this.profils.find((p) => p.nom === this.reference) ?? null);
  constats = $derived<Constat[]>(this.actuel ? diagnostiquer({ ...this.actuel, liaisons: this.liaisons }, this.montage, paquet, this.profilReference) : []);
  problemes = $derived(this.constats.filter((c) => c.gravite === 'probleme').length);
  resultats = $derived(chercher(this.q, paquet, this.liaisons, 40));
  /** Clés « carte/action » des actions trouvées par la recherche. */
  trouvees = $derived(new Set(this.resultats.map((a) => `${a.carte}/${a.id}`)));
  /** Clés des actions touchées par une modification en attente. */
  changees = $derived(new Set(this.modifs.map((m) => `${m.carte}/${m.action}`)));

  async charger() {
    this.charge = true;
    try {
      const b = await api.etatCommandes();
      const erreurs: string[] = b.erreur ? [b.erreur] : [];
      const lire = <T>(quoi: string, f: () => T): T | null => {
        try { return f(); } catch (e) { erreurs.push(`${quoi} : ${e instanceof Error ? e.message : e}`); return null; }
      };
      this.actuel = b.actuel ? lire('Commandes du jeu', () => lireCommandes(b.actuel!.xml)) : null;
      if (this.actuel) this.erreurEcriture = null;
      this.profils = nommerProfils(b.profils.flatMap((p) => lire(p.nom, () => ({ fichier: p.nom, profil: lireCommandes(p.xml) })) ?? []));
      const gremlin = b.gremlin ? lire('Profil Joystick Gremlin', () => lireGremlin(b.gremlin!.xml)) : null;
      this.montage = monter(gremlin);
      this.mode = modeAffiche(this.montage, this.mode, gremlin?.demarrage);
      if (this.reference === null && this.profils.length) this.reference = this.profils[0].nom;
      this.erreurs = erreurs;
      this.brut = b;
    } catch (e) {
      this.erreurs = [String(e)];
    } finally {
      this.charge = false;
    }
  }

  choisirReference(nom: string) {
    this.reference = nom;
    localStorage.setItem(CLE_REF, nom);
  }

  emissions(cote: Cote, c: Controle, p: Partie, mode = this.mode): Emission[] {
    return this.montage.emissions.get(clePartie(cote, c.id, p.id, mode)) ?? [];
  }
  fonction(cote: Cote, c: Controle, p: Partie, mode = this.mode): Fonction | undefined {
    return this.montage.fonctions.get(clePartie(cote, c.id, p.id, mode));
  }
  /** Les actions posées sur une commande, toutes situations confondues, la plus simple d'abord. */
  affectations(cote: Cote, c: Controle, p: Partie, mode = this.mode): Affectation[] {
    return [...(this.tableau.parPartie.get(clePartie(cote, c.id, p.id, mode)) ?? [])]
      .sort((a, b) => Number(a.appui === 'long') - Number(b.appui === 'long') || ORDRE_FACONS.indexOf(a.facon) - ORDRE_FACONS.indexOf(b.facon));
  }
  dansContexte(a: Affectation): boolean {
    return this.contexte === 'tous' || contexteDe(a.liaison.carte)?.id === this.contexte;
  }
  /** Les parties d'une commande qui servent dans la couche affichée. */
  parties(cote: Cote, c: Controle): Partie[] {
    return c.parties.filter((p) => this.emissions(cote, c, p).length || this.fonction(cote, c, p)?.modes.length || this.fonction(cote, c, p)?.souris);
  }
  /** La commande porte-t-elle une action trouvée par la recherche, dans une couche quelconque ? */
  trouve(cote: Cote, c: Controle): boolean {
    if (!this.q.trim()) return false;
    return this.montage.modes.some((m) => c.parties.some((p) => this.affectations(cote, c, p, m.id).some((a) => this.trouvees.has(`${a.liaison.carte}/${a.liaison.action}`))));
  }

  /** Où une action est posée sur les sticks (première source). */
  ou(carte: string, action: string): Source | null {
    for (const l of this.liaisons)
      if (l.carte === carte && l.action === action) {
        const s = this.montage.sources.get(l.entree)?.[0];
        if (s) return s;
      }
    return null;
  }
  /** Montre une action : bonne situation, bonne couche, bonne commande. */
  montrer(carte: string, action: string) {
    const s = this.ou(carte, action);
    this.contexte = contexteDe(carte)?.id ?? 'tous';
    if (s) { this.mode = s.mode; this.selection = { cote: s.cote, controle: s.controle }; }
  }

  lier(carte: string, action: string, entree: string, extra: { activation?: string; multiTap?: number } = {}) {
    this.ajouter({ type: 'lier', carte, action, entree, ...extra });
  }
  ajouter(...m: Modification[]) {
    this.modifs = ajouterModifications(this.modifs, m);
    this.ecrit = null;
  }
  annuler(i: number) { this.modifs = this.modifs.filter((_, k) => k !== i); }

  /** Pose l'action en cours de déplacement sur cette commande, dans la couche affichée. */
  poser(cote: Cote, c: Controle, p: Partie) {
    const e = this.emissions(cote, c, p).find((x) => !x.macro);
    if (!this.pose || !e) return;
    const { carte, action, activation, multiTap } = this.pose;
    this.lier(carte, action, e.entree, { activation, multiTap });
    this.pose = null;
    this.selection = { cote, controle: c.id };
  }

  nomModif(m: Modification): string {
    const a = paquet.actions.find((x) => x.carte === m.carte && x.id === m.action);
    return a ? nomAction(a) : m.action;
  }

  async ecrire(nom: string) {
    if (!this.modifs.length) return;
    if (!this.actuel) {
      this.erreurEcriture = 'Commandes du jeu non lues : lance le jeu une fois, puis « Relire les fichiers ».';
      return;
    }
    this.erreurEcriture = null;
    try {
      const xml = fabriquerProfil(this.actuel, this.modifs, nom, this.profils[0]);
      const chemin = await api.ecrireProfilCommandes(nom, xml);
      this.ecrit = { nom, chemin };
      this.modifs = [];
      this.volet = null;
      await this.charger();
      this.choisirReference(nom);
    } catch (e) {
      this.erreurEcriture = e instanceof Error ? e.message : String(e);
    }
  }
}

export const ecran = new EcranCommandes();
export { CONTEXTES, SOLR2, paquet };
