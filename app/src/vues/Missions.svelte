<script lang="ts">
  // « Missions » : les contrats en cours et toutes les missions du jeu, chacune avec sa fiche (étapes
  // d'avance, objets demandés, où les trouver, où livrer). Lecture seule : rien n'est envoyé au jeu.
  import BugsConnus from '../composants/BugsConnus.svelte';
  import { onMount } from 'svelte';
  import { formatJour, fleches } from '@copilote/ui';
  import { titreMission } from '@copilote/missions';
  import { etat } from '../lib/etat.svelte';
  import { prix } from '../lib/encyclopedie.svelte';
  import { lesDeroules, preparerFiches, situationMissions, suivre, vueMissions as vue } from '../lib/missions.svelte';
  import { chargerPlans } from '../lib/plans.svelte';
  import FicheMission from '../missions/FicheMission.svelte';

  let message = $state('');
  let limite = $state(80);
  onMount(() => {
    preparerFiches().catch((e) => (message = `Données illisibles : ${e}`));
    chargerPlans().catch(() => {}); // sans elles, la fiche ne montre pas les récompenses
  });

  const cat = $derived(lesDeroules());
  const situation = situationMissions();
  const chemin = $derived(situation.chemin);
  const enCours = $derived(situation.contrats.map(suivre));
  const cherche = $derived(!!vue.recherche.trim() || !!vue.genre);
  const liste = $derived(cat && cherche ? cat.chercher(vue.recherche, vue.genre) : []);
  $effect(() => { void vue.recherche; void vue.genre; limite = 80; });

  const suivie = $derived(enCours.find((s) => `mission:${s.contrat.missionId}` === vue.choisie));
  const preparee = $derived(!suivie && vue.choisie?.startsWith('contrat:') ? vue.choisie.slice('contrat:'.length) : null);
  const parDefaut = $derived(suivie ?? (preparee ? null : cherche ? null : (enCours.find((s) => s.contrat.titre === etat.mission?.titre) ?? enCours[0] ?? null)));
  const idPreparee = $derived(preparee ?? (parDefaut ? null : (liste[0]?.id ?? null)));

  function avancement(s: (typeof enCours)[number]): string {
    if (s.lignes.length && !s.deroule?.a_charger) return `${s.lignes.filter((l) => l.etat !== 'a_trouver').length} sur ${s.lignes.length} réunis`;
    return s.contrat.objectif ?? 'Objectif pas encore annoncé';
  }
</script>

<div class="ecran">
  <header>
    <h1>Missions</h1>
    <span class="c-legende droite" role="status">
      {#if message}{message}{:else if prix.etat === 'chargement'}Demande des boutiques à UEX…
      {:else if cat}Fichiers du jeu {cat.paquet.version_jeu}, lus le {formatJour(cat.paquet.lu_le)}{/if}
    </span>
  </header>
  <BugsConnus ecran="missions" />

  {#if cat}
    <div class="deux">
      <section class="c-plaque gauche" aria-label="Choix de la mission">
        <h2>En cours</h2>
        <ul class="liste courte" {@attach fleches}>
          {#each enCours as s (s.contrat.missionId)}
            {const choisie = $derived(s === parDefaut)}
            <li><button type="button" class={{ ligne: true, choisie }} aria-current={choisie} onclick={() => (vue.choisie = `mission:${s.contrat.missionId}`)}>
              <span class="noms"><b>{s.contrat.titre ?? (s.deroule ? titreMission(s.deroule) : null) ?? 'Contrat sans titre'}</b><small>{avancement(s)}</small></span>
            </button></li>
          {:else}<li class="c-vide rien">Aucun contrat accepté. Cherche une mission pour la préparer d'avance.</li>{/each}
        </ul>

        <h2>Préparer une mission</h2>
        <input type="search" placeholder="Un titre, un objet demandé…" aria-label="Chercher une mission" bind:value={vue.recherche} oninput={() => (vue.choisie = null)} />
        <select aria-label="Genre de mission" bind:value={vue.genre} onchange={() => (vue.choisie = null)}>
          <option value="">Tous les genres</option>
          {#each cat.genres as g (g)}<option value={g}>{g}</option>{/each}
        </select>
        {#if cherche}
          <p class="c-legende" role="status">{liste.length.toLocaleString('fr-FR')} mission{liste.length > 1 ? 's' : ''}</p>
          <ul class="liste longue c-defile" {@attach fleches}>
            {#each liste.slice(0, limite) as m (m.id)}
              <li><button type="button" class={{ ligne: true, choisie: m.id === idPreparee }} aria-current={m.id === idPreparee} onclick={() => (vue.choisie = `contrat:${m.id}`)}>
                <span class="noms"><b>{m.titre}</b><small>{m.resume}</small></span>
              </button></li>
            {:else}<li class="c-vide rien">Rien ne correspond. Les titres du jeu sont souvent en anglais : essaie un objet demandé.</li>{/each}
            {#if liste.length > limite}<li><button type="button" class="petit" onclick={() => (limite += 200)}>Afficher la suite</button></li>{/if}
          </ul>
        {/if}
      </section>

      {#if parDefaut}
        {#key parDefaut.contrat.missionId}<FicheMission deroule={parDefaut.deroule} contrat={parDefaut.contrat} contratId={parDefaut.contrat.contratId} {chemin} />{/key}
      {:else if idPreparee}
        {#key idPreparee}<FicheMission deroule={cat.de(idPreparee)} contratId={idPreparee} {chemin} />{/key}
      {:else}
        <section class="accueil c-vide">
          <p>Accepte un contrat en jeu : sa fiche s'ouvre ici, avec toutes ses étapes, les objets à réunir et où les trouver.</p>
          <p>Ou cherche une mission à gauche pour préparer ta course avant de l'accepter.</p>
        </section>
      {/if}
    </div>
  {:else if !message}<p class="c-vide">Lecture des missions…</p>{/if}
</div>

<style>
  .ecran { height: calc(100 * var(--vh, 1vh) - var(--page-haut) - var(--page-bas)); display: flex; flex-direction: column; gap: var(--e-4); }
  header { display: flex; align-items: center; gap: var(--e-5); flex-wrap: wrap; }
  h1 { margin: 0; }
  .droite { margin-left: auto; }
  .deux { flex: 1; min-height: 0; display: grid; grid-template-columns: minmax(300px, 380px) minmax(0, 1fr); gap: var(--e-4); }
  .gauche { display: flex; flex-direction: column; gap: var(--e-2); min-height: 0; padding: 14px; }
  h2 { margin: 2px 0 0; font-size: var(--t-mini); font-weight: 600; letter-spacing: var(--capitales); text-transform: uppercase; color: var(--c-texte); }
  p { margin: 0; }
  .liste { list-style: none; margin: 0 -6px; padding: 0; }
  .courte { flex: none; max-height: 40%; overflow: auto; margin-bottom: var(--e-3); }
  .longue { flex: 1; min-height: 0; overflow: auto; margin-bottom: -14px; padding-bottom: 8px; border-top: 1px solid var(--c-trait); }
  .ligne { display: flex; align-items: center; gap: var(--e-2); width: 100%; min-height: 50px; padding: 6px 10px; background: none; box-shadow: none; text-align: left; font-weight: 400; }
  .ligne:hover { background: var(--c-voile); box-shadow: none; }
  .ligne.choisie { background: var(--c-accent-fond); box-shadow: inset 2px 0 0 var(--c-accent); }
  .noms { flex: 1; min-width: 0; display: flex; flex-direction: column; }
  .noms b, .noms small { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .noms b { font-weight: 550; font-size: var(--t-petit); }
  .noms small { font-size: var(--t-mini); color: var(--c-texte-doux); }
  .rien { padding: var(--e-3) 6px; }
  .accueil { display: flex; flex-direction: column; justify-content: center; align-items: center; gap: var(--e-2); text-align: center; }
</style>
