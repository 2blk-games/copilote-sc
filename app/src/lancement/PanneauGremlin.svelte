<script lang="ts">
  // Les profils Joystick Gremlin : lequel charger, le modifier dans Gremlin, en faire une copie.
  import { open } from '@tauri-apps/plugin-dialog';
  import { formatJour } from '@copilote/ui';
  import { api } from '../lib/api';
  import { memeChemin } from './constats';
  import { lancement as l } from './etat.svelte';
  import Version from './Version.svelte';
  import { messageDe, type Agir } from './sequence';

  let { agir }: { agir: Agir } = $props();

  let copie = $state<{ chemin: string; nom: string } | null>(null);
  let erreur = $state<string | null>(null);
  const g = $derived(l.gremlin);

  /** Change le profil ; s'il est déjà ouvert, Gremlin est rouvert avec le nouveau. */
  const utiliser = (chemin: string) => agir(async () => {
    await l.regler({ profilGremlin: chemin });
    if (g?.lance) await l.ouvrirGremlin(false, chemin);
  });
  async function ajouter() {
    const f = await open({ title: 'Profil Joystick Gremlin', filters: [{ name: 'Profil Joystick Gremlin', extensions: ['xml'] }] });
    if (typeof f === 'string') await utiliser(f);
  }
  async function copier(e: SubmitEvent) {
    e.preventDefault();
    if (!copie) return;
    erreur = null;
    try {
      await api.lancementCopierProfil(copie.chemin, copie.nom);
      copie = null;
      await l.lireGremlin();
    } catch (err) { erreur = messageDe(err); }
  }
</script>

{#if g?.exe}
  <Version outil="gremlin" {agir} />
  <ul>
    {#each g.profils as p (p.chemin)}
      {const choisi = $derived(memeChemin(p.chemin, g.choisi))}
      <li class={{ choisi }}>
        <span class="nom">
          <strong>{p.nom}</strong>
          <span class="c-legende" title={p.chemin}>{p.modes.length} couche{p.modes.length > 1 ? 's' : ''} · modifié le {formatJour(new Date(p.modifieMs))}</span>
        </span>
        {#if choisi}<span class="c-etiq actif">Profil de lancement</span>
        {:else}<button type="button" class="petit" onclick={() => utiliser(p.chemin)}>Utiliser</button>{/if}
        <button type="button" class="petit" onclick={() => agir(() => l.ouvrirGremlin(true, p.chemin))}>Modifier dans Gremlin</button>
        <button type="button" class="petit" onclick={() => { copie = { chemin: p.chemin, nom: `${p.nom} (copie)` }; erreur = null; }}>Dupliquer</button>
      </li>
    {:else}<li class="c-vide">Aucun profil trouvé.</li>
    {/each}
  </ul>
  {#if copie}
    <form onsubmit={copier}>
      <label>Nom de la copie <input type="text" bind:value={copie.nom} maxlength="80" /></label>
      <button type="submit" class="principal">Créer la copie</button>
      <button type="button" onclick={() => (copie = null)}>Annuler</button>
    </form>
  {/if}
  {#if erreur}<p class="c-ton-danger" role="alert">{erreur}</p>{/if}
  <div class="gestes">
    <button type="button" onclick={ajouter}>Ajouter un profil…</button>
    {#if g.lance}
      <button type="button" onclick={() => agir(() => api.lancementFermerGremlin(false))}>Fermer Gremlin</button>
      <button type="button" class="danger" onclick={() => agir(() => api.lancementFermerGremlin(true))}>Fermer de force</button>
    {/if}
  </div>
  <p class="c-legende">Changer de profil referme Gremlin et le rouvre avec le nouveau. Fermer de force perd une modification non enregistrée dans Gremlin.</p>
{/if}

<style>
  ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; }
  li { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; padding: 12px 0; border-bottom: 1px solid var(--c-trait); }
  .nom { flex: 1 1 240px; min-width: 0; display: flex; flex-direction: column; gap: 3px; }
  .nom strong { font-weight: 600; color: var(--c-texte-fort); overflow-wrap: anywhere; }
  form, .gestes { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 10px; }
  form label { flex: 1 1 260px; display: flex; flex-direction: column; gap: 5px; font-size: var(--t-mini); color: var(--c-texte-doux); }
  p { margin: 0; }
</style>
