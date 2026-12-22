<script lang="ts">
  // Propose la nouvelle version au lancement (ADR 0010). Rien ne s'installe sans le clic du joueur.
  import { onMount } from 'svelte';
  import { check, type Update } from '@tauri-apps/plugin-updater';
  import { relaunch } from '@tauri-apps/plugin-process';

  let maj = $state<Update | null>(null);
  let etape = $state<'propose' | 'telecharge' | 'erreur'>('propose');
  let recu = $state(0);
  let total = $state(0);
  let ferme = $state(false);

  onMount(() => {
    // Laisse l'app démarrer avant d'aller voir sur GitHub ; sans réseau, on se tait.
    const t = setTimeout(async () => {
      try { maj = await check(); } catch (e) { console.warn('mise à jour non vérifiée', e); }
    }, 4000);
    return () => clearTimeout(t);
  });

  async function installer() {
    if (!maj) return;
    etape = 'telecharge';
    try {
      await maj.downloadAndInstall((ev) => {
        if (ev.event === 'Started') total = ev.data.contentLength ?? 0;
        else if (ev.event === 'Progress') recu += ev.data.chunkLength;
      });
      await relaunch();
    } catch (e) {
      console.error(e);
      etape = 'erreur';
    }
  }
  const pct = $derived(total ? Math.min(100, Math.round((recu / total) * 100)) : 0);
</script>

{#if maj && !ferme}
  <aside class="maj" role="status">
    {#if etape === 'propose'}
      <p><strong>Version {maj.version} disponible</strong> <span>(tu as la {maj.currentVersion})</span></p>
      {#if maj.body}<p class="notes">{maj.body}</p>{/if}
      <div class="boutons">
        <button class="ok" onclick={installer}>Mettre à jour</button>
        <button onclick={() => (ferme = true)}>Plus tard</button>
      </div>
    {:else if etape === 'telecharge'}
      <p><strong>Téléchargement de la {maj.version}</strong> {total ? pct + ' %' : ''}</p>
      <div class="barre"><i style:width={pct + '%'}></i></div>
      <p class="notes">L'app se relance toute seule une fois installée.</p>
    {:else}
      <p><strong>La mise à jour a échoué.</strong> Réessaie plus tard.</p>
      <div class="boutons"><button onclick={() => (ferme = true)}>Fermer</button></div>
    {/if}
  </aside>
{/if}

<style>
  .maj {
    position: fixed; right: 20px; bottom: 20px; z-index: 50; width: 340px;
    padding: 16px 18px; border-radius: 18px;
    background: var(--plaque, #16243e); color: var(--texte, #eaf2ff);
    box-shadow: 0 12px 40px rgb(0 0 0 / 45%);
    animation: entre 280ms ease-out;
  }
  p { margin: 0 0 8px; }
  span, .notes { color: var(--sourdine, #93a4bf); font-size: 0.9em; white-space: pre-line; }
  .notes { max-height: 120px; overflow: auto; }
  .boutons { display: flex; gap: 8px; margin-top: 10px; }
  .barre { height: 6px; border-radius: 3px; background: rgb(255 255 255 / 10%); overflow: hidden; }
  .barre i { display: block; height: 100%; background: var(--accent, #7fd0ff); transition: width 200ms; }
  @keyframes entre { from { opacity: 0; transform: translateY(12px); } }
  @media (prefers-reduced-motion: reduce) { .maj { animation: none; } }
</style>
