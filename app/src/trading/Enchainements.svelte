<script lang="ts">
  // « Enchaînements » : deux ou trois trajets à la suite, trajets à vide comptés, classés par profit attendu par heure.
  // Même forme que « Routes » : la liste à gauche, les étapes de l'enchaînement choisi à droite.
  import { Pastille, formatNombre } from '@copilote/ui';
  import type { TripPlan } from '@copilote/trading';
  import { analyserHistorique, marche, trading } from '../lib/marche.svelte';
  import { court, duree, pc, tonChance } from './format';

  const plans = $derived(trading.enchainements);
  const cle = (p: TripPlan) => p.legs.map((l) => `${l.cid}:${l.tb.id}:${l.tv.id}`).join('|');
  let choisi = $state<string | null>(null);
  const courant = $derived(plans.find((p) => cle(p) === choisi) ?? plans[0] ?? null);
  $effect(() => { if (plans.length) void analyserHistorique(plans.flatMap((p) => p.legs)); });

  const arrets = (p: TripPlan) => p.legs.flatMap((l) => [l.tb.nickname ?? '', l.tv.nickname ?? '']).filter((x, k, a) => k === 0 || x !== a[k - 1]);
  const pire = (p: TripPlan) => Math.min(...p.legs.map((l) => l.conf));
  const mise = (p: TripPlan) => Math.max(...p.legs.map((l) => l.invest));
</script>

{#if !trading.donnees}
  <p class="c-vide etat" role="status">{#if marche.erreur}Impossible de joindre UEX pour le moment ({marche.erreur}).{:else}Lecture des prix et des stocks sur UEX…{/if}</p>
{:else if !plans.length}
  <p class="c-vide etat">Pas assez de routes fiables pour construire un enchaînement avec tes réglages.</p>
{:else}
  <div class="deux">
    <section class="liste" aria-label="Enchaînements">
      <p class="c-legende tete">Les meilleurs enchaînements depuis ta position. Un même stock n'est jamais compté deux fois.</p>
      <ol>
        {#each plans as p, i (cle(p))}
          <li>
            <button type="button" class={['plan', tonChance(pire(p)), { choisi: courant === p }]} aria-pressed={courant === p} onclick={() => (choisi = cle(p))}>
              <span class="rang">{i + 1}</span>
              <span class="quoi">
                <b>{p.legs.length} trajets, {duree(p.t)}</b>
                <span class="chemin">{#each arrets(p) as a, k (k)}{#if k}<span class="fleche">→</span>{/if}{a}{/each}</span>
              </span>
              <span class="fait"><b class="c-ton-{tonChance(pire(p))}">{pc(pire(p))}</b><span class="c-legende">maillon le moins sûr</span></span>
              <span class="fait"><b>{court(mise(p))}</b><span class="c-legende">de mise au plus</span></span>
              <span class="gain"><b>{court(p.p)}</b><span class="c-legende">{court(p.p / (p.t / 60))} par heure</span></span>
            </button>
          </li>
        {/each}
      </ol>
    </section>
    {#if courant}
      <article class="fiche c-plaque" aria-label="Étapes de l'enchaînement">
        <header>
          <h2>{courant.legs.length} trajets en {duree(courant.t)}</h2>
          <div class="chiffres">
            <div><span class="c-mot">Profit attendu</span><span class="c-n2 c-ton-ok">{court(courant.p)}<span class="c-unite">aUEC</span></span></div>
            <div><span class="c-mot">Par heure</span><span class="c-n2">{court(courant.p / (courant.t / 60))}</span></div>
            <div><span class="c-mot">Mise au plus</span><span class="c-n2">{court(mise(courant))}</span></div>
          </div>
        </header>
        <ol class="etapes">
          {#each courant.legs as l, j (j)}
            {#if courant.gaps[j] > 0.5}
              <li class="vide"><span class="c-legende">{j ? 'Trajet à vide' : 'Rejoindre le départ'} : {Math.round(courant.gaps[j])} min</span></li>
            {/if}
            <li class="etape">
              <span class="numero">{j + 1}</span>
              <div class="corps">
                <p class="titre"><b>{l.name}</b><span class="plus c-ton-ok">+{court(l.exp)}</span></p>
                <p class="chemin">{l.tb.nickname} <span class="fleche">→</span> {l.tv.nickname}</p>
                <p class="c-legende">{formatNombre(l.qty)} SCU en {l.plan.n} caisses, {Math.round(l.core)} min.</p>
                <Pastille ton={tonChance(l.pFull ?? l.conf)}>{l.pFull != null ? `Stock suffisant ${pc(l.pFull)}` : `Fiabilité estimée ${pc(l.conf)}`}</Pastille>
              </div>
            </li>
          {/each}
        </ol>
      </article>
    {/if}
  </div>
{/if}

<style>
  .etat { padding: var(--e-6) var(--e-5); max-width: 70ch; line-height: 1.5; }
  .deux { flex: 1; min-height: 0; display: grid; grid-template-columns: minmax(0, 1.55fr) minmax(420px, 1fr); gap: var(--e-5); }
  .liste { display: flex; flex-direction: column; gap: var(--e-3); min-height: 0; }
  .tete { margin: 0; min-height: 40px; display: flex; align-items: center; }
  ol { margin: 0; padding: 0; list-style: none; }
  .liste ol { flex: 1; min-height: 0; overflow: auto; padding: 0 6px 2px 0; display: flex; flex-direction: column; gap: 8px; }
  .plan {
    position: relative; display: grid; grid-template-columns: 34px minmax(0, 1fr) 150px 120px 128px; align-items: center; gap: var(--e-4);
    width: 100%; min-height: 76px; padding: 12px 18px 12px 20px; border-radius: var(--r-grand); background: var(--plaque); box-shadow: inset 0 0 0 1px var(--c-trait);
    text-align: left; font-weight: 400; font-size: var(--t-petit); color: var(--c-texte);
  }
  .plan::before { content: ''; position: absolute; left: 8px; top: 14px; bottom: 14px; width: 3px; border-radius: 2px; background: var(--c-ok); }
  .plan.attention::before { background: var(--c-attention); }
  .plan.danger::before { background: var(--c-danger); }
  .plan:hover { background: var(--plaque); box-shadow: inset 0 0 0 1px var(--c-trait-fort); }
  .plan.choisi { background: linear-gradient(180deg, rgba(127, 208, 255, 0.16), rgba(127, 208, 255, 0.07)); box-shadow: inset 0 0 0 1.5px var(--c-accent); }
  .rang { font-size: var(--t-fort); font-weight: 600; font-stretch: var(--etroit); color: var(--c-texte-discret); text-align: center; }
  .choisi .rang { color: var(--c-accent); }
  .quoi { min-width: 0; display: flex; flex-direction: column; gap: 3px; }
  .quoi b { font-size: var(--t-titre); font-weight: 600; font-stretch: var(--etroit); color: var(--c-texte-fort); }
  .chemin { margin: 0; color: var(--c-texte-doux); }
  .quoi .chemin { line-height: 1.4; }
  .fleche { color: var(--c-accent); margin: 0 6px; }
  .fait, .gain { display: flex; flex-direction: column; gap: 3px; text-align: right; white-space: nowrap; }
  .fait b { font-weight: 600; color: var(--c-texte-fort); font-variant-numeric: tabular-nums; }
  .gain b { font-size: var(--t-fort); font-weight: 600; font-stretch: var(--etroit); line-height: 1; color: var(--c-texte-fort); font-variant-numeric: tabular-nums; }

  .fiche { display: flex; flex-direction: column; gap: var(--e-5); padding: var(--e-5); overflow: auto; min-height: 0; }
  header { display: flex; flex-direction: column; gap: var(--e-4); }
  h2 { margin: 0; font-size: var(--t-ecran); font-stretch: var(--etroit); line-height: 1.1; }
  .chiffres { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: var(--e-4); padding: var(--e-4) 0; border-block: 1px solid var(--c-trait); }
  .chiffres > div { display: flex; flex-direction: column; gap: 7px; min-width: 0; }
  .etapes { display: flex; flex-direction: column; }
  .etape { display: grid; grid-template-columns: 34px minmax(0, 1fr); gap: var(--e-4); }
  .numero { display: grid; place-items: center; width: 34px; height: 34px; border-radius: 50%; background: var(--c-accent-fond); box-shadow: inset 0 0 0 1px rgba(127, 208, 255, 0.5); color: var(--c-accent-texte); font-weight: 600; }
  .corps { display: flex; flex-direction: column; align-items: flex-start; gap: 5px; padding-bottom: var(--e-5); }
  .corps p { margin: 0; }
  .titre { display: flex; align-items: baseline; justify-content: space-between; gap: var(--e-3); width: 100%; }
  .titre b { font-size: var(--t-titre); font-stretch: var(--etroit); color: var(--c-texte-fort); }
  .plus { font-size: var(--t-titre); font-weight: 600; font-stretch: 88%; font-variant-numeric: tabular-nums; }
  /* Le fil qui relie les étapes : il descend du rond jusqu'à l'étape suivante. */
  .etape { position: relative; }
  .etape:not(:last-child)::before { content: ''; position: absolute; left: 16.5px; top: 38px; bottom: 4px; width: 1px; background: var(--c-trait-fort); }
  .vide { margin: -8px 0 12px 16.5px; padding: 4px 0 4px 33px; border-left: 1px dashed var(--c-trait-fort); }
</style>
