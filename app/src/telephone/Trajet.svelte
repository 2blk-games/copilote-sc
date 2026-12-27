<script lang="ts">
  // Le trajet tracé sur la Carte du PC, en une ligne : l'étape à viser et la touche qui ouvre la carte
  // du jeu. Garder le doigt 1 s vaut déverrouillage (ADR 0006). Le nom est copié sur le PC, pas ici.
  import { Icone } from '@copilote/ui';
  import BoutonMaintien from '../composants/BoutonMaintien.svelte';
  import { proposee, suivreActions } from '../lib/commande.svelte';
  import { CARTE_DU_JEU, guidage, lectureGuidage, viserEtape } from '../lib/guidage.svelte';
  import { invoke } from '../lib/pont';
  import { liaison } from './liaison.svelte';

  $effect(suivreActions);
  const g = $derived(lectureGuidage());
  const total = $derived(guidage.plan?.etapes.length ?? 0);
  const nom = $derived(g?.etape.nom ?? '');
  let retour = $state('');
  $effect(() => { void nom; void g?.phase; retour = ''; });
  async function viser() {
    retour = await viserEtape(nom, true, () => invoke('copier_etape'));
    navigator.vibrate?.(25);
  }
</script>

{#if g && g.phase !== 'voyage'}
  <section class="trajet" aria-label="Trajet en cours">
    <Icone nom="quantum" taille={22} />
    <div>
      {#if retour}<p role="status">{retour}</p>
      {:else if g.phase === 'arrive'}<b>Arrivé</b><small>{nom}</small>
      {:else if g.phase === 'portail'}<b>Traverse le portail</b><small>vers {g.etape.puis}</small>
      {:else}<b>{nom}</b><small>{g.phase === 'regle' ? 'Route réglée' : 'À viser'}{total > 1 ? `, étape ${g.index + 1} sur ${total}` : ''}</small>{/if}
    </div>
    {#if g.phase === 'viser' && liaison.actions && proposee(CARTE_DU_JEU)}<span class="touche"><BoutonMaintien onaction={viser}>Carte du jeu</BoutonMaintien></span>{/if}
  </section>
{/if}

<style>
  .trajet { display: flex; align-items: center; gap: 0.7rem; min-width: 0; margin-bottom: 8px; padding: 6px 8px 6px 12px; border-radius: var(--r-moyen); background: rgba(var(--rvb-accent), 0.09); color: var(--c-accent); }
  div { flex: 1; min-width: 0; line-height: 1.2; }
  b { display: block; font-size: 1.15rem; font-weight: 600; color: var(--c-texte-fort); overflow-wrap: anywhere; }
  small { font-size: 1rem; color: var(--c-texte-doux); }
  p { margin: 0; font-size: 1rem; color: var(--c-texte); }
  .touche { flex: none; width: 9.5rem; }
</style>
