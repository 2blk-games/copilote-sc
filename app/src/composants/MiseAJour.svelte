<script lang="ts">
  // Propose la nouvelle version au lancement (ADR 0010). Rien ne s'installe sans le clic du joueur.
  import { onMount } from 'svelte';
  import { nomVersion } from '../lib/version';
  import { reglages } from '../lib/reglages.svelte';
  import { installer, majTrouvee, verifierMaj, version } from '../lib/version.svelte';

  const maj = $derived(majTrouvee());
  const pose = $derived(version.installation);
  const pct = $derived(Math.round((pose?.part ?? 0) * 100));

  onMount(() => {
    if (!reglages.auto.maj) return;
    // Laisse l'app démarrer avant d'aller voir sur GitHub ; sans réseau, on se tait.
    const t = setTimeout(verifierMaj, 4000);
    return () => clearTimeout(t);
  });
</script>

{#if (maj || pose) && !version.bulleFermee}
  <aside class="maj" role="status">
    {#if pose?.echec}
      <p><strong>L'installation a échoué.</strong> Rien n'a changé. Réessaie plus tard.</p>
      <div class="boutons"><button type="button" onclick={() => (version.bulleFermee = true)}>Fermer</button></div>
    {:else if pose}
      <p><strong>Téléchargement de la {nomVersion(pose.version)}</strong> {pct ? pct + ' %' : ''}</p>
      <div class="c-barre" role="progressbar" aria-label="Téléchargement" aria-valuemin="0" aria-valuemax="100" aria-valuenow={pct} style:--p={pct}><i></i></div>
      <p class="notes">L'app se relance toute seule une fois installée.</p>
    {:else if maj}
      <p><strong>Version {nomVersion(maj.version)} disponible</strong> <span>(tu as la {nomVersion(maj.currentVersion)})</span></p>
      {#if maj.body}<p class="notes">{maj.body}</p>{/if}
      <div class="boutons">
        <button type="button" class="principal" onclick={installer}>Mettre à jour</button>
        <button type="button" onclick={() => (version.bulleFermee = true)}>Plus tard</button>
      </div>
    {/if}
  </aside>
{/if}

<style>
  /* Une vitre opaque posée au-dessus du pied : rien ne doit se lire au travers. */
  .maj {
    position: fixed; right: 16px; bottom: 52px; z-index: 50; width: 360px;
    padding: 14px 16px; border: 1px solid var(--c-trait-fort); border-left: 3px solid var(--c-accent); border-radius: var(--r-grand);
    background: var(--c-opaque); color: var(--c-texte);
    box-shadow: 0 12px 40px rgb(0 0 0 / 45%);
  }
  p { margin: 0 0 var(--e-2); }
  strong { font-weight: 600; color: var(--c-texte-fort); }
  span, .notes { color: var(--c-texte-doux); font-size: var(--t-legende); }
  .notes { max-height: 120px; overflow: auto; white-space: pre-line; }
  .boutons { display: flex; gap: var(--e-2); margin-top: var(--e-3); }
  .c-barre { margin-bottom: var(--e-3); }
</style>
