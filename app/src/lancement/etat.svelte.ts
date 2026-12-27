// L'état de l'écran Lancement : ce que les étapes ont lu en dernier, partagé avec leurs panneaux.
import { open } from '@tauri-apps/plugin-dialog';
import { api, type Config, type EtatGremlin, type EtatHidHide, type EtatJeu, type Manette, type Publication } from '../lib/api';
import { modifierConfig } from '../lib/config';
import { reglages } from '../lib/reglages.svelte';
import { Mouvements, profilChoisi, sticksACacher, suitDansHidHide } from './constats';
import { avisVersion, type AvisVersion, type OutilSuivi } from './versions';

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
  /** Version de chaque outil dont le joueur ne veut plus entendre parler ; la suivante sera annoncée. */
  versionsTues: Partial<Record<OutilSuivi, string>>;
}
/** Dernières versions des outils, demandées une fois par jour au plus. */
const CLE_VERSIONS = 'copilote.outils.versions.v1';
const JOUR_MS = 86_400_000;
interface Publiees { le: number; liste: Publication[] }
function lirePubliees(): Publiees {
  try { return { le: 0, liste: [], ...JSON.parse(localStorage.getItem(CLE_VERSIONS) ?? '{}') }; } catch { return { le: 0, liste: [] }; }
}
function lireReglages(): Reglages {
  const defaut = { auto: false, lanceur: true, ignores: [], sautees: [], versionsTues: {} };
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
  publiees = $state.raw<Publiees>(lirePubliees());
  /** `attente` : demande en cours ; `echec` : GitHub n'a pas répondu. */
  demandeVersions = $state<'repos' | 'attente' | 'echec'>('repos');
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

  /** Le joueur montre où est un programme ; l'app le retient. */
  async choisirExe(titre: string, cle: 'gremlinExe' | 'lanceurRsi') {
    const f = await open({ title: titre, filters: [{ name: 'Programme', extensions: ['exe'] }] });
    if (typeof f !== 'string') return false;
    await this.regler({ [cle]: f });
    return true;
  }
  /** Le joueur montre un autre Joystick Gremlin : tout ce qui visait l'ancien suit, sur ce même clic. */
  async changerGremlin() {
    const avant = this.gremlin;
    if (!(await this.choisirExe('Joystick Gremlin', 'gremlinExe'))) return;
    // L'ancien d'abord fermé : l'app retient celui qui est ouvert, et deux Gremlin se disputeraient les vJoy.
    if (avant?.lance) await api.lancementFermerGremlin(false);
    await this.lireGremlin();
    const h = await this.lireHidHide();
    if (suitDansHidHide(h, this.gremlin!, this.aCacher)) await this.masquer(true);
    if (avant?.lance) await this.ouvrirGremlin();
  }

  /** L'avis sur la version d'un outil ; null s'il n'est pas installé, ou pas encore lu. */
  avis(outil: OutilSuivi): AvisVersion | null {
    const present = outil === 'gremlin' ? this.gremlin?.exe : this.hidhide?.installe;
    if (!present) return null;
    return avisVersion(outil, this[outil]?.version, this.publiees.liste.find((p) => p.outil === outil), Date.now());
  }
  /** Le numéro à signaler dans la liste des étapes : une version qui a fait ses preuves, et que le joueur n'a pas écartée. */
  aSignaler(outil: OutilSuivi): string | null {
    const a = reglages.auto.outils ? this.avis(outil) : null;
    return a?.etat === 'nouvelle' && this.reglages.versionsTues[outil] !== a.derniere ? a.derniere : null;
  }
  taire(outil: OutilSuivi, version: string | null) {
    const { [outil]: _, ...reste } = this.reglages.versionsTues;
    this.reglages.versionsTues = version ? { ...reste, [outil]: version } : reste;
    this.garderReglages();
  }
  /** Demande les dernières versions. Sans `force` : une fois par jour, et seulement si le joueur l'accepte. */
  async chercherVersions(force = false) {
    if (this.demandeVersions === 'attente') return;
    if (!force && (!reglages.auto.outils || this.demandeVersions === 'echec' || Math.abs(Date.now() - this.publiees.le) < JOUR_MS)) return;
    this.demandeVersions = 'attente';
    try {
      const recues = await api.versionsOutils();
      // Un outil resté sans réponse garde ce qu'on savait de lui.
      const liste = [...this.publiees.liste.filter((p) => !recues.some((r) => r.outil === p.outil)), ...recues];
      this.publiees = { le: Date.now(), liste };
      localStorage.setItem(CLE_VERSIONS, JSON.stringify(this.publiees));
      this.demandeVersions = 'repos';
    } catch (e) {
      console.info('versions des outils', e);
      this.demandeVersions = 'echec';
    }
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
