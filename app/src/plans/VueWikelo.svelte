<script lang="ts">
  // Les échanges de Wikelo : ce qu'il donne, ce qu'il demande, avec une case par objet apporté.
  import { Icone, Onglets, fleches } from '@copilote/ui';
  import { accesContrat, chercherWikelo, nomDe, type Cible, type Contrat } from '@copilote/missions';
  import { ACCES, exigenceLisible, exigences, titreDe } from '../lib/plans';
  import { donnees, estVisee, mesPlans, viser } from '../lib/plans.svelte';
  import Besoins from './Besoins.svelte';

  const d = $derived(donnees()!);
  let recherche = $state('');
  let genre = $state<'tous' | 'vaisseau' | 'objet'>('tous');
  let { choisi = $bindable(null) }: { choisi?: string | null } = $props();
  const cibleDe = (w: Contrat): Cible => `wikelo:${w.ids[0]}`;
  const avance = (w: Contrat) => mesPlans.coches[cibleDe(w)]?.length ?? 0;
  const liste = $derived(chercherWikelo(d.cat, recherche, genre));
  const w = $derived(liste.find((x) => x.ids[0] === choisi) ?? liste[0]);
</script>

<div class="deux">
  <section class="c-plaque gauche" aria-label="Échanges de Wikelo">
    <input type="search" placeholder="Une récompense, un objet demandé…" aria-label="Chercher un échange" bind:value={recherche} />
    <Onglets nom="Type de récompense" actif={genre} onchoisir={(id: string) => (genre = id as typeof genre)}
      choix={[{ id: 'tous', nom: 'Tout' }, { id: 'vaisseau', nom: 'Vaisseaux' }, { id: 'objet', nom: 'Équipement' }]} />
    <p class="c-legende compte" role="status">{liste.length} échange{liste.length > 1 ? 's' : ''}</p>
    <ul class="liste c-defile" {@attach fleches}>
      {#each liste as x (x.ids[0])}
        <li><button type="button" class={{ ligne: true, choisie: x === w }} aria-current={x === w} onclick={() => (choisi = x.ids[0])}>
          <span class="noms"><b>{titreDe(x)}</b><small>{(x.objets ?? []).map(nomDe).join(', ') || 'Récompense non précisée'}</small></span>
          {#if estVisee(cibleDe(x))}<span class="c-mot c-ton-accent">{avance(x)} / {x.wikelo?.length ?? 0}</span>{/if}
        </button></li>
      {:else}<li class="c-vide rien">Aucun échange ne correspond.</li>{/each}
    </ul>
  </section>

  {#if w}
    {const cible = $derived(cibleDe(w))}
    {const total = $derived(w.wikelo?.length ?? 0)}
    <section class="c-plaque fiche">
      <header>
        <div>
          <h2>{titreDe(w)}</h2>
          <p class="c-legende">{w.suite ? "Proposé après d'autres échanges avec Wikelo." : 'Aucune condition préalable dans les fichiers du jeu.'}
            {#each exigences(d.cat.paquet, w) as e (e.join())} {exigenceLisible(d.cat.paquet, e)}.{/each}</p>
        </div>
        <button type="button" class={{ principal: !estVisee(cible) }} onclick={() => viser(cible, !estVisee(cible))}>
          <Icone nom="chasse" />{estVisee(cible) ? 'Retirer de ma chasse' : 'Ajouter à ma chasse'}
        </button>
      </header>
      <div class="echange">
        <div>
          <h3>Tu lui apportes</h3>
          <div class="avance"><div class="c-barre ok" style:--p={total ? (avance(w) / total) * 100 : 0}><i></i></div><span class="c-legende">{avance(w)} sur {total} réuni{avance(w) > 1 ? 's' : ''}</span></div>
          {#key cible}<Besoins {cible} />{/key}
        </div>
        <div>
          <h3>Il te donne</h3>
          <ul class="dons">
            {#each w.objets ?? [] as o, i (i)}<li><Icone nom={o.vaisseau ? 'vaisseau' : 'echange'} /><b>{nomDe(o)}</b>{#if (o.quantite ?? 1) > 1}<span>× {o.quantite}</span>{/if}</li>{/each}
            {#each w.reputation ?? [] as r, i (i)}<li class="doux"><Icone nom="rang" />+{r[2]} de réputation</li>{/each}
          </ul>
          {#if w.rang?.length}<p class="c-mot c-ton-{ACCES[accesContrat(d.cat.paquet, w, mesPlans.rangs)].ton}">{ACCES[accesContrat(d.cat.paquet, w, mesPlans.rangs)].mot}</p>{/if}
          {#if w.a_confirmer}<p class="c-legende">Activé par le serveur : pas certain qu'il soit en jeu.</p>{/if}
        </div>
      </div>
    </section>
  {/if}
</div>

<style>
  .deux { flex: 1; min-height: 0; display: grid; grid-template-columns: minmax(300px, 400px) minmax(0, 1fr); gap: var(--e-4); }
  .gauche { display: flex; flex-direction: column; gap: var(--e-2); min-height: 0; padding: 14px; }
  .compte { margin: 2px 0 0; }
  .liste { flex: 1; min-height: 0; overflow: auto; list-style: none; margin: 0 -14px -14px; padding: 0 8px 8px; border-top: 1px solid var(--c-trait); }
  .ligne { display: flex; align-items: center; gap: var(--e-2); width: 100%; min-height: 50px; padding: 6px 10px; background: none; box-shadow: none; text-align: left; font-weight: 400; }
  .ligne:hover { background: var(--c-voile); box-shadow: none; }
  .ligne.choisie { background: var(--c-accent-fond); box-shadow: inset 2px 0 0 var(--c-accent); }
  .noms { flex: 1; min-width: 0; display: flex; flex-direction: column; }
  .noms b, .noms small { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .noms b { font-weight: 550; font-size: var(--t-petit); }
  .noms small { font-size: var(--t-mini); color: var(--c-texte-doux); }
  .rien { padding: var(--e-4) 10px; }
  .fiche { min-height: 0; overflow: auto; }
  header { display: flex; align-items: flex-start; justify-content: space-between; gap: var(--e-4); }
  header button { display: inline-flex; align-items: center; gap: var(--e-2); flex: none; }
  h2 { margin: 0 0 4px; font-size: var(--t-ecran); }
  h3 { margin: 0 0 var(--e-2); }
  p { margin: 0; }
  .echange { display: grid; grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr); gap: var(--e-6); margin-top: var(--e-5); }
  .avance { display: flex; align-items: center; gap: var(--e-3); margin-bottom: 4px; }
  .avance .c-barre { flex: 1; }
  .dons { list-style: none; margin: 0 0 var(--e-3); padding: 0; }
  .dons li { display: flex; align-items: center; gap: var(--e-2); padding: 9px 0; color: var(--c-accent); }
  .dons li + li { border-top: 1px solid rgba(140, 185, 255, 0.1); }
  .dons b { font-weight: 550; color: var(--c-texte-fort); }
  .dons span { margin-left: auto; color: var(--c-texte); }
  .dons .doux { color: var(--c-texte-doux); }
</style>
