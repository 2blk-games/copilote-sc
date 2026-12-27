<script lang="ts">
  // Propose la nouvelle version au lancement (ADR 0010). Rien ne s'installe sans le clic du joueur.
  import { onMount } from 'svelte';
  import { relaunch } from '@tauri-apps/plugin-process';
  import { reglages } from '../lib/reglages.svelte';
  import { nomVersion } from '../lib/version';
  import { majTrouvee, verifierMaj, version } from '../lib/version.svelte';

  let etape = $state<'propose' | 'telecharge' | 'erreur'>('propose');
  let recu = $state(0);
  let total = $state(0);
  const maj = $derived(majTrouvee());
  const retour = $derived(version.etat.genre === 'disponible' && !!version.etat.retour);
  const ferme = $derived(version.bulleFermee);

  onMount(() => {
    if (!reglages.auto.maj) return;
    // Laisse l'app démarrer avant d'aller voir sur GitHub ; sans réseau, on se tait.
    const t = setTimeout(verifierMaj, 4000);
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
      <p><strong>{retour ? `Revenir à la version publique ${maj.version}` : `Version ${nomVersion(maj.version)} disponible`}</strong> <span>(tu as la {nomVersion(maj.currentVersion)})</span></p>
      {#if maj.body}<p class="notes">{maj.body}</p>{/if}
      <div class="boutons">
        <button type="button" class="principal" onclick={installer}>{retour ? 'Revenir' : 'Mettre à jour'}</button>
        <button type="button" onclick={() => (version.bulleFermee = true)}>Plus tard</button>
      </div>
    {:else if etape === 'telecharge'}
      <p><strong>Téléchargement de la {nomVersion(maj.version)}</strong> {total ? pct + ' %' : ''}</p>
      <div class="c-barre" role="progressbar" aria-label="Téléchargement" aria-valuemin="0" aria-valuemax="100" aria-valuenow={pct} style:--p={pct}><i></i></div>
      <p class="notes">L'app se relance toute seule une fois installée.</p>
    {:else}
      <p><strong>La mise à jour a échoué.</strong> Réessaie plus tard.</p>
      <div class="boutons"><button type="button" onclick={() => (version.bulleFermee = true)}>Fermer</button></div>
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
