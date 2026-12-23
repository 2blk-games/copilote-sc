<script lang="ts">
  // La tuile : une vitre à peine arrondie, un filet de lumière en haut, et son titre en capitales
  // précédé d'un picto. `note` s'affiche à droite du titre, `outils` y pose des boutons.
  // `ton="voix"` : la tuile où le copilote parle (trait glacier à gauche). `ton="alerte"` : rouge.
  // `nue` : pas de marge intérieure, pour un contenu qui va jusqu'aux bords (tableau, carte).
  import type { Snippet } from 'svelte';
  import Icone from './Icone.svelte';
  import type { NomIcone } from '../icones';

  let { etiquette, icone, note, outils, ton = 'neutre', nue = false, children }: {
    etiquette?: string;
    icone?: NomIcone;
    note?: string | null;
    outils?: Snippet;
    ton?: 'neutre' | 'voix' | 'attention' | 'alerte';
    nue?: boolean;
    children: Snippet;
  } = $props();
</script>

<section class={['tuile', ton, { nue }]}>
  {#if etiquette}
    <header class="tete">
      {#if icone}<Icone nom={icone} />{/if}
      <h2 class="etiquette">{etiquette}</h2>
      {#if note}<span class="note">{note}</span>{/if}
      {#if outils}<span class="outils">{@render outils()}</span>{/if}
    </header>
  {/if}
  {@render children()}
</section>

<style>
  .tuile {
    position: relative;
    display: flex;
    flex-direction: column;
    gap: var(--tuile-ecart, var(--e-2));
    min-width: 0;
    padding: var(--tuile-marge, 13px 16px 14px);
    border: 1px solid var(--c-trait);
    border-radius: var(--r-grand);
    background: var(--plaque);
    overflow: hidden;
  }
  .tuile::before { content: ''; position: absolute; left: 0; right: 0; top: 0; height: 1px; background: var(--reflet); pointer-events: none; }
  .tuile.nue { padding: 0; }
  .tete { display: flex; align-items: center; gap: var(--e-2); min-height: 18px; white-space: nowrap; color: var(--c-accent); }
  .nue .tete { padding: var(--tuile-tete, 13px 16px 0); }
  .etiquette {
    margin: 0;
    font-size: var(--t-mini);
    font-stretch: var(--largeur-texte);
    font-weight: 600;
    line-height: 1.2;
    letter-spacing: var(--capitales);
    text-transform: uppercase;
    color: var(--c-texte);
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .note { margin-left: auto; font-size: var(--t-mini); color: var(--c-texte-doux); overflow: hidden; text-overflow: ellipsis; }
  .outils { margin-left: auto; display: inline-flex; align-items: center; gap: 6px; }
  .note + .outils { margin-left: var(--e-2); }
  .voix { border-left: 3px solid var(--c-accent); background: linear-gradient(90deg, rgba(22, 36, 62, 0.92), rgba(12, 21, 38, 0.74)); }
  .attention { border-color: rgba(255, 195, 90, 0.5); }
  .attention .tete { color: var(--c-attention); }
  .alerte { border-color: var(--c-danger); background: linear-gradient(180deg, rgba(74, 20, 34, 0.82), rgba(40, 12, 22, 0.82)); }
  .alerte .tete { color: var(--c-danger); }
  .alerte .etiquette { color: var(--c-danger-texte); }
</style>
