<script lang="ts">
  // « Plans et récompenses » : quoi gagner, par quel contrat, avec quoi le fabriquer.
  // Lecture seule : les données viennent des fichiers du jeu, les plans reçus du journal.
  import BugsConnus from '../composants/BugsConnus.svelte';
  import { onMount, untrack } from 'svelte';
  import { Icone, Onglets, formatJour } from '@copilote/ui';
  import { etat } from '../lib/etat.svelte';
  import { api } from '../lib/api';
  import { chargerPlans, donnees, joueur, mesPlans, plansInconnus, relireRecus } from '../lib/plans.svelte';
  import { prendreFiche } from '../lib/demande.svelte';
  import { nav, vueDe } from '../lib/navigation.svelte';
  import Gains from '../plans/Gains.svelte';
  import VuePlans from '../plans/VuePlans.svelte';
  import VueWikelo from '../plans/VueWikelo.svelte';
  import VueChasse from '../plans/VueChasse.svelte';
  import VueRangs from '../plans/VueRangs.svelte';

  // La vue ouverte est retenue avec celles des autres écrans : on la retrouve en revenant sur Plans.
  const VUES = [{ id: 'plans' }, { id: 'wikelo' }, { id: 'chasse' }, { id: 'rangs' }];
  const vue = $derived(vueDe('plans', VUES));
  let choisi = $state<string | null>(null);
  let message = $state('');
  let occupe = $state(false);

  onMount(() => {
    chargerPlans().catch((e) => (message = `Données illisibles : ${e}`));
    relireRecus();
    const t = setInterval(relireRecus, 5000);
    return () => clearInterval(t);
  });

  const d = $derived(donnees());
  const acquis = $derived(d ? d.cat.paquet.plans.filter((p) => p.depart || joueur().possedes.has(p.id)).length : 0);
  const onglets = $derived([
    { id: 'plans', nom: 'Plans' }, { id: 'wikelo', nom: 'Wikelo' },
    { id: 'chasse', nom: mesPlans.chasse.length ? `Ma chasse (${mesPlans.chasse.length})` : 'Ma chasse' }, { id: 'rangs', nom: 'Mes rangs' },
  ]);
  function ouvrir(id: string) { choisi = id; nav.vues.plans = 'plans'; }
  let echange = $state<string | null>(null);
  // Une fiche demandée par la recherche rapide : un plan, ou un échange de Wikelo (par son rang).
  $effect(() => {
    if (!d) return;
    const f = prendreFiche('plans');
    if (!f) return;
    untrack(() => {
      const rang = /^contrat:wikelo-(\d+)$/.exec(f)?.[1];
      if (rang) { echange = d.cat.paquet.wikelo[Number(rang)]?.ids[0] ?? null; nav.vues.plans = 'wikelo'; } else ouvrir(f.replace(/^plan:/, ''));
    });
  });

  async function importer() {
    occupe = true;
    message = 'Lecture des anciens journaux…';
    try {
      const avant = joueur().possedes.size;
      await api.importerHistorique();
      await relireRecus();
      const n = joueur().possedes.size - avant;
      message = n > 0 ? `${n} plan${n > 1 ? 's' : ''} retrouvé${n > 1 ? 's' : ''}.` : 'Aucun autre plan dans tes anciens journaux.';
    } catch (e) {
      message = String(e);
    } finally {
      occupe = false;
    }
  }
</script>

<div class="ecran">
  <header>
    <h1>Plans et récompenses</h1>
    <Onglets nom="Vues" choix={onglets} actif={vue} onchoisir={(id: string) => (nav.vues.plans = id)} />
    <div class="droite">
      {#if message}<span class="c-legende" role="status">{message}</span>{/if}
      {#if d}<span class="acquis"><b class="c-n3">{acquis}</b> plans acquis</span>{/if}
      <button type="button" class="petit" onclick={importer} disabled={occupe} title="Retrouve les plans reçus dans les parties d'avant">Lire mes anciennes parties</button>
    </div>
  </header>
  <BugsConnus ecran="plans" />

  {#if d}
    {#if etat.contrats.length && vue === 'plans'}
      <section class="c-plaque encours" aria-label="Contrats en cours">
        <span class="etiquette"><Icone nom="contrat" />À gagner en ce moment</span>
        <Gains onouvrir={ouvrir} max={3} />
      </section>
    {/if}
    {#if vue === 'plans'}<VuePlans bind:choisi />
    {:else if vue === 'wikelo'}<VueWikelo bind:choisi={echange} />
    {:else if vue === 'chasse'}<VueChasse onouvrir={ouvrir} />
    {:else}<VueRangs />{/if}
    <footer class="c-legende">
      Fichiers du jeu {d.cat.paquet.version_jeu}, lus le {formatJour(d.cat.paquet.lu_le)}. Le montant en aUEC est fixé par le serveur, il n'y est pas.
      {#if plansInconnus().length}Reçus mais inconnus de ces données : {plansInconnus().join(', ')}.{/if}
    </footer>
  {:else if !message}<p class="c-vide">Lecture des plans…</p>{/if}
</div>

<style>
  .ecran { height: calc(100 * var(--vh, 1vh) - var(--page-haut) - var(--page-bas)); display: flex; flex-direction: column; gap: var(--e-4); }
  header { display: flex; align-items: center; gap: var(--e-5); flex-wrap: wrap; }
  h1 { margin: 0; }
  .droite { margin-left: auto; display: flex; align-items: center; gap: var(--e-3); }
  .acquis { color: var(--c-texte-doux); font-size: var(--t-petit); }
  .acquis b { color: var(--c-ok); }
  .encours { flex: none; display: flex; flex-direction: column; gap: var(--e-2); max-height: 200px; overflow: auto; padding: 12px 16px; }
  .etiquette { display: flex; align-items: center; gap: var(--e-2); height: 22px; font-size: var(--t-mini); font-weight: 600; letter-spacing: var(--capitales); text-transform: uppercase; color: var(--c-texte); }
  .etiquette :global(svg) { color: var(--c-accent); }
  footer { flex: none; }
</style>
