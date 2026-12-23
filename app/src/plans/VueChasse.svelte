<script lang="ts">
  // La liste de chasse : chaque cible et ses cases, puis le total de ce qu'il reste à réunir.
  import { Icone, Tuile } from '@copilote/ui';
  import { avancement, besoinsDe, nomDe, possede, resteAReunir, type Cible } from '@copilote/missions';
  import { ouTrouver, quantiteDe, titreDe } from '../lib/plans';
  import { donnees, joueur, mesPlans, viser } from '../lib/plans.svelte';
  import Besoins from './Besoins.svelte';

  let { onouvrir }: { onouvrir: (id: string) => void } = $props();
  const d = $derived(donnees()!);
  const idDe = (c: Cible) => c.slice(c.indexOf(':') + 1);
  const nom = (c: Cible) => {
    if (c.startsWith('plan:')) { const p = d.cat.plan(idDe(c)); return p ? nomDe(p) : null; }
    const w = d.cat.paquet.wikelo.find((x) => x.ids.includes(idDe(c)));
    return w ? titreDe(w) : null;
  };
  const cibles = $derived(mesPlans.chasse.map((c) => ({ c, nom: nom(c), acquis: !!d.cat.plan(idDe(c)) && possede(d.cat.plan(idDe(c))!, joueur()), emplacements: besoinsDe(d.cat, c).length, ...avancement(d.cat, c, mesPlans.coches) })));
  const reste = $derived(resteAReunir(d.cat, mesPlans.chasse, mesPlans.coches));
</script>

{#if cibles.length}
  <div class="deux">
    <div class="cibles">
      {#each cibles as x (x.c)}
        <section class="c-plaque">
          <header>
            <Icone nom={x.c.startsWith('plan:') ? 'plan' : 'echange'} />
            <div class="nom">
              {#if x.nom && x.c.startsWith('plan:')}<button type="button" class="ouvrir" onclick={() => onouvrir(idDe(x.c))}>{x.nom}</button>
              {:else}<h3>{x.nom ?? 'Cible absente de cette version du jeu'}</h3>{/if}
              <small>{!x.c.startsWith('plan:') ? 'Échange Wikelo' : x.acquis ? 'À fabriquer, plan acquis' : 'Plan encore à gagner'}{x.auChoix ? ` · ${x.total} emplacements au choix sur ${x.emplacements}` : ''}</small>
            </div>
            <span class="c-mot {x.complet ? 'c-ton-ok' : ''}">{x.complet ? 'Complet' : `${x.faits} / ${x.total}`}</span>
            <button type="button" class="petit" aria-label="Retirer {x.nom ?? 'la cible'} de ma chasse" onclick={() => viser(x.c, false)}><Icone nom="fermer" taille={13} /></button>
          </header>
          <Besoins cible={x.c} ou={false} />
        </section>
      {/each}
    </div>
    <Tuile etiquette="Reste à réunir" icone="chasse" note="{reste.length} matière{reste.length > 1 ? 's' : ''}">
      <ul>
        {#each reste as r (r.nom + (r.scu !== undefined))}
          {const lieux = $derived(ouTrouver(d.gisements(r.nom)))}
          <li>
            <span class="quoi"><b>{nomDe(r)}</b>
              <small>{[lieux, (r.qualite_min ?? 0) > 1 ? `qualité ${r.qualite_min} ou plus` : null, r.pour.length > 1 ? `pour ${r.pour.length} cibles` : null, r.au_choix ? 'remplaçable' : null].filter(Boolean).join(' · ')}</small></span>
            <span class="c-n3">{quantiteDe(r)}</span>
          </li>
        {:else}<li class="c-ton-ok">Tout est réuni.</li>{/each}
      </ul>
    </Tuile>
  </div>
{:else}
  <section class="c-plaque vide">
    <h2>Rien en chasse pour l'instant</h2>
    <p>Ouvre un plan ou un échange de Wikelo et clique « Ajouter à ma chasse ». L'app additionne ici tout ce qu'il te reste à trouver, et où le miner.</p>
  </section>
{/if}

<style>
  .deux { flex: 1; min-height: 0; display: grid; grid-template-columns: minmax(0, 1.35fr) minmax(320px, 1fr); gap: var(--e-4); align-items: start; overflow: auto; }
  .cibles { columns: 2 320px; column-gap: var(--e-3); }
  .cibles section { break-inside: avoid; margin-bottom: var(--e-3); padding: 13px 16px 6px; }
  header { display: flex; align-items: center; gap: var(--e-2); color: var(--c-accent); margin-bottom: 4px; }
  .nom { flex: 1; min-width: 0; display: flex; flex-direction: column; align-items: flex-start; }
  h3, .ouvrir { margin: 0; font-size: 1.0625rem; font-weight: 600; font-stretch: var(--etroit); color: var(--c-texte-fort); text-align: left; }
  .ouvrir { min-height: 0; padding: 0; background: none; box-shadow: none; }
  .ouvrir:hover { background: none; box-shadow: none; color: var(--c-accent-texte); text-decoration: underline; text-underline-offset: 3px; }
  small { font-size: var(--t-mini); color: var(--c-texte-doux); }
  ul { list-style: none; margin: 0; padding: 0; }
  li { display: flex; align-items: center; justify-content: space-between; gap: var(--e-3); padding: 9px 0; }
  li + li { border-top: 1px solid rgba(140, 185, 255, 0.1); }
  .quoi { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
  .quoi b { font-weight: 550; color: var(--c-texte-fort); }
  .vide { max-width: 640px; }
  .vide h2 { margin: 0 0 var(--e-2); }
  .vide p { margin: 0; color: var(--c-texte-doux); line-height: 1.5; }
</style>
