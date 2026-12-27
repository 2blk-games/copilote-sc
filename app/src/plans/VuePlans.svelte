<script lang="ts">
  import Apercu3D from './Apercu3D.svelte';
  // Chercher un plan : la liste à gauche, la fiche à droite (recette, contrats qui le donnent, qualité).
  import { untrack } from 'svelte';
  import { Curseur, Icone, ListeDeroulante, Tuile, fleches } from '@copilote/ui';
  import { accesPlan, chercherPlans, effetsQualite, nomDe, possede, type Categorie } from '@copilote/missions';
  import { ACCES, bonusLisible, CATEGORIES, dureeLisible, genreDe, proprieteDe } from '../lib/plans';
  import { donnees, estVisee, filtres, joueur, marquerPossede, mesPlans, recuDuJeu, viser } from '../lib/plans.svelte';
  import Besoins from './Besoins.svelte';
  import Origines from './Origines.svelte';

  let { choisi = $bindable(null) }: { choisi?: string | null } = $props();
  const d = $derived(donnees()!);

  let limite = $state(100);
  let qualite = $state(800);

  const choixCategories = [{ id: '', nom: 'Toutes les catégories' }, ...Object.entries(CATEGORIES).map(([id, nom]) => ({ id, nom }))];
  const liste = $derived(chercherPlans(d.cat, {
    recherche: filtres.recherche, categorie: (filtres.categorie || null) as Categorie | null, obtenables: filtres.obtenables, ouverts: filtres.ouverts, possedes: filtres.manquants ? 'non' : null,
  }, joueur()));
  $effect(() => { void Object.values(filtres); limite = 100; });

  // Un plan demandé d'ailleurs (contrat en cours, chasse) s'ouvre même si les filtres le cachent.
  const plan = $derived(d.cat.plan(choisi ?? '') ?? liste[0]);
  $effect(() => { void plan?.id; untrack(() => (qualite = 800)); });
  const aMoi = $derived(!!plan && possede(plan, joueur()));
  const cible = $derived(`plan:${plan?.id ?? ''}` as const);
  const effets = $derived(plan ? effetsQualite(plan, qualite) : []);
  /** La classe de l'objet dans le jeu : l'identifiant du plan sans son préfixe (vérifié sur 1 692 des 1 720 plans de la 5.0.0). */
  const classeDe = (p: { id: string }) => (/^bp_craft_[a-z0-9_-]+$/i.test(p.id) ? p.id.slice(9) : '');
</script>

<div class="deux">
  <section class="c-plaque gauche" aria-label="Recherche de plans">
    <input type="search" placeholder="Un objet, un fabricant, une matière…" aria-label="Chercher un plan" bind:value={filtres.recherche} oninput={() => (choisi = null)} />
    <ListeDeroulante bind:value={filtres.categorie} choix={choixCategories} nom="Catégorie" />
    <div class="filtres">
      <button type="button" class={['petit', { actif: filtres.obtenables }]} aria-pressed={filtres.obtenables} onclick={() => (filtres.obtenables = !filtres.obtenables)}>Gagnables</button>
      <button type="button" class={['petit', { actif: filtres.ouverts }]} aria-pressed={filtres.ouverts} onclick={() => (filtres.ouverts = !filtres.ouverts)}>Ouverts à mon rang</button>
      <button type="button" class={['petit', { actif: filtres.manquants }]} aria-pressed={filtres.manquants} onclick={() => (filtres.manquants = !filtres.manquants)}>Qui me manquent</button>
    </div>
    <p class="c-legende compte" role="status">{liste.length.toLocaleString('fr-FR')} plan{liste.length > 1 ? 's' : ''}</p>
    <ul class="liste c-defile" {@attach fleches}>
      {#each liste.slice(0, limite) as p (p.id)}
        {const acces = $derived(accesPlan(d.cat, p.id, mesPlans.rangs))}
        {const mien = $derived(possede(p, joueur()))}
        <li>
          <button type="button" class={{ ligne: true, choisie: p === plan }} aria-current={p === plan} onclick={() => (choisi = p.id)}>
            <span class="noms"><b>{nomDe(p)}</b><small>{genreDe(p)}</small></span>
            {#if mien}<span class="c-mot c-ton-ok">Acquis</span>
            {:else if estVisee(`plan:${p.id}`)}<span class="c-mot c-ton-accent">En chasse</span>
            {:else if acces && acces !== 'a_regler'}<span class="c-mot c-ton-{ACCES[acces].ton}">{ACCES[acces].mot}</span>{/if}
          </button>
        </li>
      {:else}
        <li class="c-vide rien">Aucun plan ne correspond. Retire un filtre ou cherche un autre mot.</li>
      {/each}
      {#if liste.length > limite}<li><button type="button" class="petit plus" onclick={() => (limite += 200)}>Afficher la suite</button></li>{/if}
    </ul>
  </section>

  {#if plan}
    <div class="fiche">
      <header>
        <div>
          <h2>{nomDe(plan)}</h2>
          <p class="c-legende">{[genreDe(plan), plan.fabricant, `fabrication en ${dureeLisible(plan.duree_s)}`].filter(Boolean).join(' · ')}</p>
        </div>
        <div class="actions">
          <button type="button" class={{ actif: aMoi }} aria-pressed={aMoi} disabled={plan.depart} title={plan.depart ? 'Plan de départ' : recuDuJeu(plan.id) ? 'Vu dans le journal du jeu' : ''} onclick={() => marquerPossede(plan.id, !aMoi)}>
            <Icone nom={aMoi ? 'fait' : 'rond'} />{aMoi ? 'Je l\'ai' : 'Je ne l\'ai pas'}
          </button>
          <button type="button" class={{ principal: !estVisee(cible) }} onclick={() => viser(cible, !estVisee(cible))}>
            <Icone nom="chasse" />{estVisee(cible) ? 'Retirer de ma chasse' : 'Ajouter à ma chasse'}
          </button>
        </div>
      </header>
      <div class="tuiles">
        <Tuile etiquette="Où l'obtenir" icone="contrat">{#key plan.id}<Origines id={plan.id} />{/key}</Tuile>
        <div class="colonne">
          {#if classeDe(plan)}<Tuile etiquette="Aperçu" icone="vaisseau"><Apercu3D classe={classeDe(plan)} nom={nomDe(plan)} /></Tuile>{/if}
          <Tuile etiquette="Recette" icone="plan" note={plan.choisir_emplacements ? `${plan.choisir_emplacements} au choix` : null}>
            {#if plan.recette.length}<Besoins {cible} />{:else}<p class="c-vide">Recette absente des fichiers du jeu.</p>{/if}
          </Tuile>
          {#if plan.recette.some((e) => e.effets?.length)}
            <Tuile etiquette="Effet de la qualité" icone="reglages" note="qualité {qualite} sur 1000">
              <Curseur bind:value={qualite} min={0} max={1000} step={10} nom="Qualité des matières" />
              <ul class="effets">
                {#each effets as b (b.propriete + b.mode)}<li><span>{proprieteDe(d.cat.paquet, b.propriete)}</span><b>{bonusLisible(b)}</b></li>{:else}<li class="c-vide">Aucun effet à cette qualité.</li>{/each}
              </ul>
            </Tuile>
          {/if}
        </div>
      </div>
    </div>
  {/if}
</div>

<style>
  .deux { flex: 1; min-height: 0; display: grid; grid-template-columns: minmax(300px, 400px) minmax(0, 1fr); gap: var(--e-4); }
  .gauche { display: flex; flex-direction: column; gap: var(--e-2); min-height: 0; padding: 14px; }
  .filtres { display: flex; flex-wrap: wrap; gap: 6px; }
  .compte { margin: 2px 0 0; }
  .liste { flex: 1; min-height: 0; overflow: auto; list-style: none; margin: 0 -14px -14px; padding: 0 8px 8px; border-top: 1px solid var(--c-trait); }
  .ligne { display: flex; align-items: center; gap: var(--e-2); width: 100%; min-height: 50px; padding: 6px 10px; background: none; box-shadow: none; text-align: left; font-weight: 400; }
  .ligne:hover { background: var(--c-voile); box-shadow: none; }
  .ligne.choisie { background: var(--c-accent-fond); box-shadow: inset 2px 0 0 var(--c-accent); }
  .noms { flex: 1; min-width: 0; display: flex; flex-direction: column; }
  .noms b { font-weight: 550; font-size: var(--t-petit); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .noms small { font-size: var(--t-mini); color: var(--c-texte-doux); }
  .rien { padding: var(--e-4) 10px; }
  .plus { margin: var(--e-2) 10px; }
  .fiche { container-type: inline-size; min-width: 0; min-height: 0; overflow: auto; display: flex; flex-direction: column; gap: var(--e-3); }
  header { display: flex; align-items: flex-start; justify-content: space-between; gap: var(--e-4); flex-wrap: wrap; }
  h2 { margin: 0 0 4px; font-size: var(--t-ecran); }
  p { margin: 0; }
  .actions { display: flex; gap: var(--e-2); }
  .actions button { display: inline-flex; align-items: center; gap: var(--e-2); }
  .tuiles { display: grid; grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr); gap: var(--e-3); align-items: start; }
  .colonne { display: flex; flex-direction: column; gap: var(--e-3); min-width: 0; }
  .effets { list-style: none; margin: 0; padding: 0; }
  .effets li { display: flex; justify-content: space-between; gap: var(--e-3); padding: 5px 0; font-size: var(--t-petit); }
  .effets b { color: var(--c-texte-fort); font-weight: 600; font-variant-numeric: tabular-nums; }
  @container (max-width: 760px) { .tuiles { grid-template-columns: 1fr; } }
</style>
