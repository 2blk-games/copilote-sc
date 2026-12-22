<script lang="ts">
  // Marque du Copilote : un anneau ouvert (le cadran) traversé par une trajectoire. Dessin propre à l'app.
  let { taille = 34 }: { taille?: number } = $props();
</script>

<svg width={taille} height={taille} viewBox="0 0 40 40" fill="none" aria-hidden="true">
  <path d="M33.6 12.2A15.5 15.5 0 1 0 35.5 20" stroke="var(--c-accent)" stroke-width="2.6" stroke-linecap="round" />
  <path d="M11 27.5C17 26 22.5 21 26 13.5" stroke="var(--c-texte-fort)" stroke-width="2.2" stroke-linecap="round" />
  <circle cx="28.2" cy="9.6" r="3" fill="var(--c-texte-fort)" />
</svg>
