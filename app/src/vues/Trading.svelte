<script lang="ts">
  // Trading : la page v1 (copilote-sc.html), en attendant l'écran Svelte branché sur @copilote/trading.
  // L'app lui envoie le vaisseau piloté et le solde lus par la télémétrie (message dans la même origine).
  import { etat } from '../lib/etat.svelte';

  const page = '/trading-v1/index.html';
  let cadre = $state<HTMLIFrameElement | null>(null);
  let pret = $state(false);

  $effect(() => {
    const message = { type: 'copilote-etat', vaisseau: etat.vaisseau?.nom ?? null, solde: etat.solde?.aUEC ?? null };
    if (pret && cadre?.contentWindow) cadre.contentWindow.postMessage(message, location.origin);
  });
</script>

<iframe bind:this={cadre} src={page} title="Trading (v1)" onload={() => { pret = false; setTimeout(() => (pret = true), 1500); }}></iframe>

<style>
  iframe { width: 100%; height: calc(100vh - 48px); border: 0; border-radius: var(--r-grand); background: #10161a; }
</style>
