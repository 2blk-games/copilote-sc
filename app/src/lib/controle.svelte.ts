// Le contrôle après une mise à jour du jeu : relit les faits de temps en temps et garde les bulles fermées.
import { paquetCommandes } from './commandes';
import { nomAction } from './actions';
import { api, type FaitsControle } from './api';
import { annoncer, controler, nouvelleVersion, type Point, type Releve } from './controle';
import { etat } from './etat.svelte';
import { utilise } from './outils';
import { reglages } from './reglages.svelte';
import { aRemesurer } from '@copilote/graphismes';
import { verifierVisage } from './visage';
import { ecran } from '../commandes/etat.svelte';
import connues from '../../../donnees/patchs/5.0.0/actions-telemetrie.json';
import raccourcis from '../../../donnees/patchs/5.0.0/raccourcis.json';
import constructions from '../../../donnees/patchs/5.0.0/constructions.json';

const CLE = 'copilote.controle.v1';
const PERIODE_MS = 60_000;

/** Tous les identifiants d'action d'un objet de raccourcis.json. */
const identifiants = (o: unknown): string[] => (typeof o === 'string' ? [o] : o && typeof o === 'object' ? Object.values(o).flatMap(identifiants) : []);
const acceptees = connues.actions.map((a) => a.id);
const utiles = identifiants([raccourcis.energie, raccourcis.commandes]).filter((a) => acceptees.includes(a));

function lireFermees(): string[] {
  try { return JSON.parse(localStorage.getItem(CLE) ?? '[]'); } catch { return []; }
}

class Controle {
  faits = $state.raw<FaitsControle | null>(null);
  points = $state.raw<Point[]>([]);
  luLe = $state<number | null>(null);
  encours = $state(false);
  erreur = $state<string | null>(null);
  fermees = $state.raw<string[]>(lireFermees());

  nouvelle = $derived(nouvelleVersion(this.faits));
  annonce = $derived.by(() => {
    const a = this.faits && this.points.length ? annoncer(this.faits, this.points) : null;
    return a && !this.fermees.includes(a.cle) ? a : null;
  });

  fermer(cle: string) {
    // Les anciennes clés ne servent plus : seules les dernières sont gardées.
    this.fermees = [...this.fermees, cle].slice(-20);
    localStorage.setItem(CLE, JSON.stringify(this.fermees));
  }

  /** Ce qui se lit dans les fichiers : une seconde de travail, inutile à refaire pendant la partie. */
  #fichiers: { version?: string; lu: Pick<Releve, 'info' | 'telemetrieVoulue' | 'traduction' | 'visage' | 'commandes'> } | null = null;

  async #lireFichiers(): Promise<Pick<Releve, 'info' | 'telemetrieVoulue' | 'traduction' | 'visage' | 'commandes'>> {
    const { config } = await api.lireConfig();
    const sticks = utilise(reglages.outils, 'sticks');
    // Une lecture qui échoue ne doit pas empêcher de contrôler le reste.
    const [info, traduction, visage] = await Promise.all([
      config.dossierJeu ? api.inspecterDossierJeu(config.dossierJeu).catch(() => null) : null,
      api.lireTraductions().catch(() => null),
      utilise(reglages.outils, 'webcam') ? verifierVisage() : null,
      // Avec des modifications en attente dans l'écran Commandes, on garde ce qu'il a déjà lu.
      sticks && !ecran.modifs.length ? ecran.charger() : null,
    ]);
    return { info, traduction, visage, telemetrieVoulue: config.telemetrie, commandes: sticks ? { lues: !!ecran.actuel, problemes: ecran.problemes } : null };
  }

  /** N'écrit rien dans le jeu et n'y envoie rien. `complet` : relit aussi les fichiers déjà lus pour cette version. */
  async verifier(complet = true) {
    if (this.encours) return;
    this.encours = true;
    try {
      const faits = await api.lireControle();
      // Pas pendant la partie : la lecture du Data.p4k occupe le disque deux secondes.
      const v = faits.installe?.version;
      if (v && !constructions.verifiees.includes(v) && !faits.fiches && faits.comparable && !faits.installationEnCours && etat.connexions.telemetrie !== 'connectee') {
        faits.fiches = await api.comparerFiches().catch((e) => { console.warn('fiches du jeu non comparées', e); return null; });
      }
      const numero = faits.installe?.version;
      if (complet || !this.#fichiers || this.#fichiers.version !== numero) this.#fichiers = { version: numero, lu: await this.#lireFichiers() };
      const minutes = (await api.mesuresGraphismes().catch(() => null))?.minutes ?? [];
      const releve: Releve = {
        aRemesurer: numero && minutes.length ? aRemesurer(minutes, numero) : null,
        ...this.#fichiers.lu, faits, nomAction,
        connexion: etat.connexions.telemetrie,
        actionsConnues: acceptees, actionsUtiles: utiles,
        fiches: { patch: paquetCommandes.version_jeu, verifiees: constructions.verifiees },
        maintenant: Date.now(),
      };
      this.points = controler(releve);
      this.faits = faits;
      this.luLe = releve.maintenant;
      this.erreur = null;
    } catch (e) {
      this.erreur = String(e);
    } finally {
      this.encours = false;
    }
  }

  /** Guette une mise à jour du jeu, une fois par minute. Sans nouvelle version, rien d'autre n'est lu. */
  guetter() {
    const passer = async () => {
      if (etat.mode === 'demo') return;
      const f = await api.lireControle().catch(() => null);
      if (!f || !nouvelleVersion(f) || f.installationEnCours) return;
      if (!this.points.length || this.points.some((p) => p.statut !== 'ok')) await this.verifier(false);
    };
    const debut = setTimeout(passer, 6000);
    const suite = setInterval(passer, PERIODE_MS);
    return () => { clearTimeout(debut); clearInterval(suite); };
  }
}

export const controle = new Controle();
