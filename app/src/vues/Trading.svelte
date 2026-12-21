<script lang="ts">
  // Trading : la page v1 (copilote-sc.html) telle quelle, en attendant que l'écran Svelte branché
  // sur @copilote/trading (moteur de routes déjà porté et testé) la remplace en phase 1.
  const page = '/trading-v1/index.html';
</script>

<iframe src={page} title="Trading (v1)"></iframe>

<style>
  iframe { width: 100%; height: calc(100vh - 48px); border: 0; border-radius: var(--r-grand); background: #10161a; }
</style>
