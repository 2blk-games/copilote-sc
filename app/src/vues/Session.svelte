<script lang="ts">
  // Écran Session : ce que la partie a rapporté, comment le partager, les comptes à rebours,
  // la tournée de livraison, où sont tes affaires et la liste d'avant départ. Le bilan vient du journal ; le reste
  // est saisi par le joueur et reste sur ce PC.
  import { onMount } from 'svelte';
  import { Onglets } from '@copilote/ui';
  import { decouperSessions, type Ev, type SessionJeu } from '@copilote/session';
  import { api } from '../lib/api';
  import { horloge } from '../lib/etat.svelte';
  import { carnet } from '../lib/session.svelte';
  import Bilan from '../session/Bilan.svelte';
  import Partage from '../session/Partage.svelte';
  import Minuteurs from '../session/Minuteurs.svelte';
  import Tournee from '../session/Tournee.svelte';
  import Affaires from '../session/Affaires.svelte';
  import Depart from '../session/Depart.svelte';

  let vue = $state('bilan');
  let evenements = $state.raw<Ev[]>([]);
  const sessions = $derived<SessionJeu[]>(decouperSessions(evenements));
  let erreur = $state('');

  async function relire() {
    try {
      evenements = (await api.derniersEvenements(2000)) as Ev[];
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
  const aFaire = $derived(carnet.depart.filter((p) => !p.fait).length);
  const onglets = $derived([
    { id: 'bilan', nom: 'Bilan' },
    { id: 'partage', nom: 'Partage' },
    { id: 'minuteurs', nom: enCours ? `Minuteurs (${enCours})` : 'Minuteurs' },
    { id: 'tournee', nom: aLivrer ? `Tournée (${aLivrer})` : 'Tournée' },
    { id: 'affaires', nom: 'Mes affaires' },
    { id: 'depart', nom: aFaire && aFaire < carnet.depart.length ? `Avant de partir (${aFaire})` : 'Avant de partir' },
  ]);
</script>

<div class="ecran">
  <header>
    <h1>Session</h1>
    <Onglets nom="Vues" choix={onglets} actif={vue} onchoisir={(id: string) => (vue = id)} />
  </header>
  <div class="corps">
    {#if vue === 'bilan'}<Bilan {sessions} {erreur} />
    {:else if vue === 'partage'}<Partage {sessions} />
    {:else if vue === 'minuteurs'}<Minuteurs />
    {:else if vue === 'tournee'}<Tournee />
    {:else if vue === 'affaires'}<Affaires {evenements} />
    {:else}<Depart />{/if}
  </div>
</div>

<style>
  .ecran { height: calc(100 * var(--vh, 1vh) - 40px); display: flex; flex-direction: column; gap: var(--e-3); }
  header { flex: none; display: flex; align-items: center; gap: var(--e-5); flex-wrap: wrap; }
  h1 { margin: 0; }
  .corps { flex: 1; min-height: 0; overflow: auto; container-type: inline-size; }
</style>
