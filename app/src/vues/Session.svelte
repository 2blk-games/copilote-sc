<script lang="ts">
  // Écran Session : ce que la partie a rapporté, comment le partager, les comptes à rebours,
  // la tournée de livraison, où sont tes affaires, les repères à partager et la liste d'avant départ. Le bilan vient du journal ; le reste
  // est saisi par le joueur et reste sur ce PC.
  import BugsConnus from '../composants/BugsConnus.svelte';
  import { onMount } from 'svelte';
  import { Onglets } from '@copilote/ui';
  import { decouperSessions, dernierEvenement, enPartie, fusionner, lectureComplete, type Ev, type SessionJeu } from '@copilote/session';
  import { api } from '../lib/api';
  import { etat, horloge } from '../lib/etat.svelte';
  import { soucisDepart } from '@copilote/domaine';
  import { pointsDepart } from '../lib/depart.svelte';
  import { carnet } from '../lib/session.svelte';
  import { actifs } from '../lib/entraide.svelte';
  import Bilan from '../session/Bilan.svelte';
  import Partage from '../session/Partage.svelte';
  import Minuteurs from '../session/Minuteurs.svelte';
  import Tournee from '../session/Tournee.svelte';
  import Affaires from '../session/Affaires.svelte';
  import Entraide from '../session/Entraide.svelte';
  import Depart from '../session/Depart.svelte';
  import Historique from '../session/Historique.svelte';
  import Pertes from '../session/Pertes.svelte';
  import Journal from './Journal.svelte';
  import { nav, vueDe } from '../lib/navigation.svelte';

  const ONGLETS = ['bilan', 'historique', 'pertes', 'partage', 'minuteurs', 'tournee', 'affaires', 'entraide', 'depart', 'journal'].map((id) => ({ id }));
  const vue = $derived(vueDe('session', ONGLETS));
  let evenements = $state.raw<Ev[]>([]);
  /** Le journal n'est lu en entier que depuis cet instant ; null = rien ne manque. */
  let completDepuis = $state<number | null>(null);
  const dernier = $derived(dernierEvenement(evenements));
  const enCoursDeJeu = $derived(enPartie(etat.contexte, etat.connexions.telemetrie, dernier, horloge.maintenant));
  const sessions = $derived<SessionJeu[]>(decouperSessions(evenements, { enCours: enCoursDeJeu, completDepuis }));
  let erreur = $state('');
  /** Une partie ouverte depuis l'historique, souvent plus ancienne que celles du bilan. */
  let regardee = $state.raw<SessionJeu | null>(null);

  /** Le moteur rend au plus 2 000 événements par lecture. */
  const LOT = 2000;
  let toutLu = false;
  async function relire() {
    try {
      let lus = (await api.derniersEvenements(LOT)) as Ev[];
      if (!toutLu && lus.length >= LOT) {
        // Journal plus long qu'un lot : une lecture par genre, une seule fois, pour les longues sessions.
        const { parGenre } = await api.statsJournal();
        const lots = await Promise.all(parGenre.map(async ([genre, total]) => ({ genre, total, lus: (await api.derniersEvenements(LOT, genre)) as Ev[] })));
        completDepuis = lectureComplete(lots);
        lus = [...lus, ...lots.flatMap((l) => l.lus)];
      }
      toutLu = true;
      evenements = fusionner(evenements, lus);
      erreur = '';
    } catch (e) {
      erreur = String(e);
    }
  }
  onMount(() => {
    relire();
    const t = setInterval(relire, 5000);
    return () => clearInterval(t);
  });

  const enCours = $derived(carnet.minuteurs.filter((m) => m.fin > horloge.maintenant).length);
  const aLivrer = $derived(carnet.contrats.reduce((n, c) => n + c.lots.filter((l) => !l.livre).length, 0));
  // Compte ce que le jeu voit de travers sur un vaisseau posé, et la liste du joueur une fois entamée.
  const siens = $derived(carnet.depart.filter((p) => !p.fait).length);
  const aFaire = $derived((etat.contexte === 'pilote' && etat.vol?.atterri ? soucisDepart(pointsDepart()).length : 0) + (siens < carnet.depart.length ? siens : 0));
  const reperes = $derived(actifs().length);
  const onglets = $derived([
    { id: 'bilan', nom: 'Bilan' },
    { id: 'historique', nom: 'Historique' },
    { id: 'pertes', nom: 'Pertes' },
    { id: 'partage', nom: 'Partage' },
    { id: 'minuteurs', nom: enCours ? `Minuteurs (${enCours})` : 'Minuteurs' },
    { id: 'tournee', nom: aLivrer ? `Tournée (${aLivrer})` : 'Tournée' },
    { id: 'affaires', nom: 'Mes affaires' },
    { id: 'entraide', nom: reperes ? `Entraide (${reperes})` : 'Entraide' },
    { id: 'depart', nom: aFaire ? `Avant de partir (${aFaire})` : 'Avant de partir' },
    { id: 'journal', nom: 'Journal' },
  ]);
</script>

<div class="ecran">
  <header>
    <h1>Session</h1>
    <Onglets nom="Vues" choix={onglets} actif={vue} onchoisir={(id: string) => { regardee = null; nav.vues.session = id; }} />
  </header>
  <BugsConnus ecran="session" />
  <div class="corps">
    {#if vue === 'bilan'}<Bilan {sessions} {erreur} bind:regardee />
    {:else if vue === 'historique'}<Historique onouvrir={(s) => { regardee = s; nav.vues.session = 'bilan'; }} />
    {:else if vue === 'pertes'}<Pertes />
    {:else if vue === 'partage'}<Partage {sessions} />
    {:else if vue === 'minuteurs'}<Minuteurs />
    {:else if vue === 'tournee'}<Tournee />
    {:else if vue === 'affaires'}<Affaires {evenements} />
    {:else if vue === 'entraide'}<Entraide />
    {:else if vue === 'journal'}<Journal />
    {:else}<Depart {evenements} />{/if}
  </div>
</div>

<style>
  .ecran { height: calc(100 * var(--vh, 1vh) - var(--page-haut) - var(--page-bas)); display: flex; flex-direction: column; gap: var(--e-4); }
  header { flex: none; display: flex; align-items: center; gap: var(--e-5); flex-wrap: wrap; }
  h1 { margin: 0; }
  .corps { flex: 1; min-height: 0; overflow: auto; container-type: inline-size; }
</style>
