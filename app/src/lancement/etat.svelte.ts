// L'état de l'écran Lancement : ce que les étapes ont lu en dernier, partagé avec leurs panneaux.
import { api, type Config, type EtatGremlin, type EtatHidHide, type EtatJeu, type Manette } from '../lib/api';
import { modifierConfig } from '../lib/config';
import { Mouvements, profilChoisi, sticksACacher } from './constats';

const CLE = 'copilote.lancement.v1';
interface Reglages {
  /** Préparer dès l'ouverture du Copilote. */
  auto: boolean;
  /** Finir par ouvrir le lanceur RSI. */
  lanceur: boolean;
  /** Sticks du profil dont le joueur a dit ne pas se servir. */
  ignores: string[];
  /** Étapes que le joueur ne veut plus : ni vérifiées ni préparées. */
  sautees: string[];
}
function lireReglages(): Reglages {
  const defaut = { auto: false, lanceur: true, ignores: [], sautees: [] };
  try { return { ...defaut, ...JSON.parse(localStorage.getItem(CLE) ?? '{}') }; } catch { return defaut; }
}

class Lancement {
  gremlin = $state.raw<EtatGremlin | null>(null);
  hidhide = $state.raw<EtatHidHide | null>(null);
  jeu = $state.raw<EtatJeu | null>(null);
  manettes = $state.raw<Manette[]>([]);
  bouges = $state(0);
  config = $state.raw<Config | null>(null);
  reglages = $state<Reglages>(lireReglages());
  /** Gremlin est ouvert sans pouvoir servir (profil à l'arrêt, sticks perdus) ; le jeu a ouvert les sticks trop tôt. */
  gremlinARelancer = false;
  jeuARelancer = false;
  #mouvements = new Mouvements();

  profil = $derived(this.gremlin ? profilChoisi(this.gremlin) : null);
  aCacher = $derived(this.hidhide ? sticksACacher(this.hidhide, this.profil, this.config?.sticksCaches) : []);

  garderReglages() { localStorage.setItem(CLE, JSON.stringify(this.reglages)); }

  saute = (id: string) => this.reglages.sautees.includes(id);
  sauter(id: string, oui: boolean) {
    this.reglages.sautees = [...this.reglages.sautees.filter((x) => x !== id), ...(oui ? [id] : [])];
    this.garderReglages();
  }

  async lireConfig() { return (this.config = (await api.lireConfig()).config); }
  async regler(partiel: Partial<Config>) {
    this.config = await modifierConfig(partiel);
  }

  async lireGremlin() { return (this.gremlin = await api.lancementGremlin()); }
  async lireHidHide() { return (this.hidhide = await api.lancementHidHide()); }
  async lireJeu() { return (this.jeu = await api.lancementJeu()); }

  async ouvrirGremlin(regler = false, profil = this.gremlin?.choisi ?? null) {
    // Sans choix du joueur, le profil de lancement est le dernier ouvert : on le fixe avant d'en ouvrir un autre.
    const choisi = this.gremlin?.choisi;
    if (regler && choisi && !(await this.lireConfig()).profilGremlin) await this.regler({ profilGremlin: choisi });
    await api.lancementOuvrirGremlin(profil, regler);
    // Ouvert pour le modifier, le profil reste à l'arrêt : le lancement devra rouvrir Gremlin.
    this.gremlinARelancer = regler;
  }

  async masquer(oui: boolean, cles = this.aCacher) {
    const avant = this.hidhide;
    const ouvert = (await this.lireJeu()).lance;
    this.hidhide = await api.lancementMasquer(oui, [...cles]);
    // Gremlin déjà ouvert sans y être autorisé : il a perdu les sticks et ne les rouvrira pas seul.
    const exe = this.gremlin?.exe?.toLowerCase();
    if (oui && this.gremlin?.lance && !avant?.applis.some((a) => a.toLowerCase() === exe)) this.gremlinARelancer = true;
    if (ouvert) this.jeuARelancer = true;
  }

  recommencerEssai() { this.#mouvements = new Mouvements(); this.bouges = 0; }
  async lireManettes(relire = false) {
    this.manettes = await api.lancementManettes(relire);
    this.bouges = this.#mouvements.lire(this.manettes);
    return this.manettes;
  }
}

export const lancement = new Lancement();
