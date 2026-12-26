// L'écran Graphismes : le paquet du patch, l'état lu sur le PC, et l'essai en cours (il continue si on change d'écran).
import { ATTENTE_S, completer, diagnostiquer, DUREE_S, faireEssai, type Essai, type Gardee, type PaquetGraphismes, type Valeurs } from '@copilote/graphismes';
import brut from '../../../donnees/patchs/5.0.0/graphismes.json';
import { api, type MesuresGraphismes, type VueGraphismes } from './api';
import { controle } from './controle.svelte';
import { etat } from './etat.svelte';
import { reglages } from './reglages.svelte';
import { dire } from './voix.svelte';

export const paquet = brut as unknown as PaquetGraphismes;

class Graphismes {
  vue = $state.raw<VueGraphismes | null>(null);
  /** Ce que le joueur choisit à l'écran, écrit seulement quand il clique. */
  valeurs = $state<Valeurs>({});
  mesures = $state.raw<MesuresGraphismes | null>(null);
  erreur = $state('');
  message = $state('');
  occupe = $state(false);
  /** Instant où la mesure commence, après le temps de revenir au jeu. */
  debutEssai = $state<number | null>(null);
  erreurEssai = $state('');
  #nom = '';

  enPlace = $derived(completer(paquet, this.vue?.valeurs ?? {}));
  diagnostic = $derived(diagnostiquer(paquet, this.enPlace, this.vue?.materiel ?? null, this.vue?.bilans ?? [], this.mesures?.minutes[0]?.donnees));

  #recevoir(v: VueGraphismes, garder: Valeurs = {}) {
    this.vue = v;
    this.valeurs = { ...completer(paquet, v.valeurs), ...garder };
  }
  /** `modifs` : les changements en attente, gardés à la relecture. */
  async relire(modifs: Valeurs = {}) {
    if (this.occupe) return;
    try {
      const v = await api.lireGraphismes();
      if (!this.occupe) { this.#recevoir(v, modifs); this.erreur = ''; }
    } catch (e) {
      this.erreur = String(e);
    }
    await this.relireMesures();
  }
  async relireMesures() {
    const locaux = this.mesures?.essais.filter((e) => e.versionJeu === 'démo') ?? [];
    const m = await api.mesuresGraphismes().catch(() => ({ minutes: [], essais: [] }));
    this.mesures = { ...m, essais: [...locaux, ...m.essais] };
  }
  async ecrire(action: () => Promise<VueGraphismes>, fini: string) {
    this.occupe = true;
    this.erreur = this.message = '';
    try {
      this.#recevoir(await action());
      this.message = fini;
    } catch (e) {
      this.erreur = String(e);
    } finally {
      this.occupe = false;
    }
  }

  lancerEssai(nom: string) {
    this.#nom = nom.trim();
    this.erreurEssai = '';
    const debut = (this.debutEssai = Date.now() + ATTENTE_S * 1000);
    // Une minuterie peut prendre du retard quand le jeu couvre l'app : la mesure se découpe par l'heure, pas par elle.
    setTimeout(() => { if (this.debutEssai === debut) void this.#finirEssai(debut); }, (ATTENTE_S + DUREE_S + 1) * 1000);
  }
  annulerEssai() { this.debutEssai = null; }

  async #finirEssai(debut: number) {
    try {
      const mesures = (await api.directGraphismes(debut)).filter(([t]) => t <= debut + DUREE_S * 1000).map(([, m]) => m);
      const essai = faireEssai(mesures, { nom: this.#nom, lieu: etat.lieu?.chemin?.at(-1) ?? null, reglages: { ...completer(paquet, (await api.lireGraphismes()).valeurs) } });
      if (!essai) {
        this.erreurEssai = `Seulement ${mesures.length} seconde${mesures.length > 1 ? 's' : ''} de jeu reçue${mesures.length > 1 ? 's' : ''} sur ${DUREE_S}. Reste en jeu, menu fermé, pendant tout l'essai.`;
      } else if (etat.mode === 'demo') {
        // La partie simulée ne laisse rien dans la base : l'essai disparaît avec l'app.
        const local: Gardee<Essai> = { tsMs: debut, versionJeu: 'démo', donnees: essai };
        this.mesures = { minutes: this.mesures?.minutes ?? [], essais: [local, ...(this.mesures?.essais ?? [])] };
      } else {
        await api.garderEssaiGraphismes(debut, controle.faits?.installe?.version ?? this.vue?.bilans[0]?.version ?? null, essai);
        await this.relireMesures();
      }
      if (reglages.voix) dire(essai ? 'Essai terminé' : 'Essai incomplet');
    } catch (e) {
      this.erreurEssai = String(e);
    } finally {
      if (this.debutEssai === debut) this.debutEssai = null;
    }
  }
}

export const graphismes = new Graphismes();
