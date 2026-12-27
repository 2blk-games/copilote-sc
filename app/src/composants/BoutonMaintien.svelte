<script lang="ts">
  // Bouton à garder appuyé 1 s : une action vers le jeu ne part jamais d'un appui accidentel (ADR 0006).
  import { onDestroy, type Snippet } from 'svelte';
  let { onaction, children }: { onaction: () => void; children: Snippet } = $props();
  let appuye = $state(false);
  let minuteur: ReturnType<typeof setTimeout> | undefined;

  function debut() {
    if (appuye) return;
    appuye = true;
    minuteur = setTimeout(() => { appuye = false; onaction(); }, 1000);
  }
  function fin() { clearTimeout(minuteur); appuye = false; }
  const touche = (e: KeyboardEvent) => e.key === ' ' || e.key === 'Enter';
  onDestroy(() => clearTimeout(minuteur));
</script>

<button type="button" class={{ appuye }} onpointerdown={debut} onpointerup={fin} onpointerleave={fin} onpointercancel={fin} onblur={fin}
  onkeydown={(e) => { if (touche(e)) { e.preventDefault(); debut(); } }} onkeyup={(e) => { if (touche(e)) fin(); }}>
  <span>{@render children()}</span>
</button>

<style>
  button { position: relative; overflow: hidden; width: 100%; min-height: 48px; padding: 6px 16px; border: 0; border-radius: var(--r-moyen); background: var(--c-accent-fond); box-shadow: inset 0 0 0 1px rgba(var(--rvb-accent), 0.4); color: var(--c-texte-fort); font: inherit; font-weight: 600; cursor: pointer; touch-action: none; user-select: none; }
  button::before { content: ''; position: absolute; inset: 0; background: rgba(var(--rvb-accent), 0.4); transform: scaleX(0); transform-origin: 0 50%; transition: transform 0.15s; }
  button.appuye::before { transform: none; transition: transform 1s linear; }
  span { position: relative; }
</style>
