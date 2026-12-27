<script lang="ts">
  // Chaque annonce, une à une : le niveau de bavardage propose, le joueur dispose.
  import { Icone, Tuile } from '@copilote/ui';
  import { PALIERS_POSSIBLES } from '@copilote/domaine';
  import { GROUPES_ANNONCES, TOUTES_ANNONCES } from '@copilote/voix';
  import { annonceSeDit, vaisseauLeDit } from '../lib/ordinateur-de-bord.svelte';
  import { dire } from '../lib/voix.svelte';
  import { enregistrerVoix, voix } from '../lib/voix-reglages.svelte';

  const phrase = (a: (typeof TOUTES_ANNONCES)[number]) => (voix.phrases === 'completes' ? a.exemple.complet : a.exemple.court);
  const changees = $derived(TOUTES_ANNONCES.filter((a) => a.id in voix.choix).length);

  function regler(id: string, allumee: boolean) {
    const a = TOUTES_ANNONCES.find((x) => x.id === id)!;
    const { [id]: _, ...reste } = voix.choix;
    // Revenu à ce que donnent les réglages généraux : ce n'est plus un choix à part.
    voix.choix = annonceSeDit(a, {}) === allumee ? reste : { ...reste, [id]: allumee };
    enregistrerVoix();
  }

  function basculerPalier(m: number) {
    voix.paliers = PALIERS_POSSIBLES.filter((p) => (p === m ? !voix.paliers.includes(p) : voix.paliers.includes(p)));
    enregistrerVoix();
  }
</script>

<Tuile etiquette="Annonce par annonce" icone="journal" note={changees ? `${changees} réglée${changees > 1 ? 's' : ''} à la main` : 'suit le bavardage'}>
  {#each GROUPES_ANNONCES as g (g.id)}
    {const siennes = $derived(TOUTES_ANNONCES.filter((a) => a.groupe === g.id))}
    <details>
      <summary><b>{g.nom}</b> <span>{siennes.filter((a) => annonceSeDit(a)).length} sur {siennes.length}</span></summary>
      <ul>
        {#each siennes as a (a.id)}
          <li>
            <label><input type="checkbox" checked={annonceSeDit(a)} onchange={(e) => regler(a.id, e.currentTarget.checked)} />
              <span class="quoi">{a.nom}{#if a.id in voix.choix}<i title="Réglée à la main">•</i>{/if}<small>« {phrase(a)} »{#if vaisseauLeDit(a.id)}, le vaisseau le dit déjà{/if}</small></span></label>
            <button type="button" class="ecouter" aria-label="Écouter « {phrase(a)} »" title="Écouter" onclick={() => dire(phrase(a), { urgent: true })}><Icone nom="capteurs" /></button>
          </li>
          {#if a.id === 'hauteur' && annonceSeDit(a)}
            <li class="paliers" role="group" aria-label="Hauteurs annoncées">
              {#each PALIERS_POSSIBLES as m (m)}<label><input type="checkbox" checked={voix.paliers.includes(m)} onchange={() => basculerPalier(m)} />{m} m</label>{/each}
            </li>
          {/if}
        {/each}
      </ul>
    </details>
  {/each}
  {#if changees}<p><button type="button" class="lien" onclick={() => { voix.choix = {}; enregistrerVoix(); }}>Tout remettre d'origine</button></p>{/if}
</Tuile>

<style>
  details + details { border-top: 1px solid var(--c-trait); }
  summary { min-height: var(--cible); }
  summary b { flex: 1; font-weight: 600; color: var(--c-texte); }
  summary span { font-variant-numeric: tabular-nums; }
  ul { list-style: none; margin: 0 0 var(--e-3); padding: 0; }
  li { display: flex; align-items: center; gap: var(--e-3); min-height: 48px; }
  label { flex: 1; display: flex; align-items: center; gap: var(--e-3); min-width: 0; cursor: pointer; }
  .quoi { display: flex; flex-direction: column; min-width: 0; }
  .quoi small { color: var(--c-texte-doux); font-size: var(--t-legende); }
  .paliers { flex-wrap: wrap; gap: var(--e-1) var(--e-4); padding-left: 30px; }
  .paliers label { flex: none; gap: var(--e-2); min-height: 32px; font-variant-numeric: tabular-nums; }
  i { position: absolute; margin-left: -0.7em; color: var(--c-accent); font-style: normal; }
  .ecouter { min-width: var(--cible); padding: 0; background: none; box-shadow: none; color: var(--c-texte-doux); }
  .ecouter:hover { color: var(--c-accent); }
  p { margin: var(--e-2) 0 0; }
</style>
