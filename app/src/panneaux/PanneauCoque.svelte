<script lang="ts">
  // Coque et boucliers, côte à côte : deux grands chiffres, leur barre et un mot d'état.
  // Le chiffre des boucliers est leur niveau d'ensemble ; le mot d'état dit la face la plus basse.
  import { Tuile } from '@copilote/ui';
  import { boucliersCoupes, faceFaible, tonNiveau } from '@copilote/domaine';
  import { etat } from '../lib/etat.svelte';

  const v = $derived(etat.vaisseau);
  const pc = (x: number) => Math.round(x * 100);
  const motCoque = (c: number) => (c >= 0.995 ? 'Intacte' : c >= 0.6 ? 'Touchée' : c >= 0.3 ? 'Entamée' : 'Critique');
  const coupes = $derived(boucliersCoupes(v));
  const faible = $derived(faceFaible(v?.boucliers ?? null));
  const motBouclier = $derived.by(() => {
    if (!faible) return null;
    if (coupes) return { ton: 'neutre', texte: 'Coupés' } as const;
    const ton = tonNiveau(faible.part);
    if (ton === 'ok') return { ton, texte: faible.part >= 0.95 ? 'Pleins' : 'Tiennent' };
    return { ton, texte: faible.adjectif ? `Flanc ${faible.adjectif} à ${pc(faible.part)} %` : ton === 'danger' ? 'Presque vides' : 'Bas' };
  });
</script>

<Tuile etiquette="Coque et boucliers" icone="coque" note={v?.boucliers ? `${v.boucliers.faces.length} face${v.boucliers.faces.length > 1 ? 's' : ''}` : null}>
  {#if v}
    <div class="deux">
      <div>
        <span class="c-legende">Coque</span>
        {#if v.coque != null}
          <span class="c-n2 grand c-ton-{tonNiveau(v.coque) === 'ok' ? '' : tonNiveau(v.coque)}">{pc(v.coque)}<span class="c-unite">%</span></span>
          <div class={['c-barre', tonNiveau(v.coque) === 'ok' ? '' : tonNiveau(v.coque)]} role="meter" aria-label="Coque" aria-valuemin="0" aria-valuemax="100" aria-valuenow={pc(v.coque)} style:--p={pc(v.coque)}><i></i></div>
          <span class="c-mot c-ton-{tonNiveau(v.coque) === 'ok' && v.coque < 0.995 ? 'neutre' : tonNiveau(v.coque)}">{motCoque(v.coque)}</span>
        {:else}
          <span class="c-vide">Non transmise.</span>
        {/if}
      </div>
      <div>
        <span class="c-legende">Boucliers</span>
        {#if v.boucliers && motBouclier}
          <span class="c-n2 grand c-ton-{coupes ? 'neutre' : tonNiveau(v.boucliers.niveau) === 'ok' ? '' : tonNiveau(v.boucliers.niveau)}">{pc(v.boucliers.niveau)}<span class="c-unite">%</span></span>
          <div class={['c-barre', coupes ? 'neutre' : tonNiveau(v.boucliers.niveau) === 'ok' ? '' : tonNiveau(v.boucliers.niveau)]} role="meter" aria-label="Boucliers" aria-valuemin="0" aria-valuemax="100" aria-valuenow={pc(v.boucliers.niveau)} style:--p={pc(v.boucliers.niveau)}><i></i></div>
          <span class="c-mot c-ton-{motBouclier.ton}">{motBouclier.texte}</span>
        {:else}
          <span class="c-vide">Pas de bouclier.</span>
        {/if}
      </div>
    </div>
  {:else}
    <span class="c-vide">La coque et les boucliers s'affichent ici quand tu es à bord.</span>
  {/if}
</Tuile>

<style>
  .deux { display: grid; grid-template-columns: 1fr 1fr; gap: var(--e-4); }
  .deux > div { display: flex; flex-direction: column; gap: 7px; min-width: 0; }
  .grand { font-size: 2.75rem; }
</style>
