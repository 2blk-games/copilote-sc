<script lang="ts">
  // Curseur à glisser : la piste se remplit en bleu glacier jusqu'à la poignée.
  let { value = $bindable(0), min = 0, max = 100, step = 1, nom, oninput }: {
    value?: number;
    min?: number;
    max?: number;
    step?: number;
    nom: string;
    oninput?: (valeur: number) => void;
  } = $props();
  const p = $derived(max > min ? Math.min(100, Math.max(0, ((value - min) / (max - min)) * 100)) : 0);
</script>

<input type="range" {min} {max} {step} bind:value aria-label={nom} style:--p={p} oninput={() => oninput?.(value)} />
