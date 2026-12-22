<script lang="ts">
  // Les derniers événements du journal, en une ligne chacun : depuis quand, quoi, et le détail utile.
  // Relu toutes les 5 s (le journal complet est dans le module Journal).
  import { onMount } from 'svelte';
  import { Tuile, formatEcart } from '@copilote/ui';
  import type { EvenementJournal } from '@copilote/domaine';
  import { api } from '../lib/api';
  import { horloge } from '../lib/etat.svelte';

  let { lignes = 5 }: { lignes?: number } = $props();
  let evenements: EvenementJournal[] = $state([]);
  let erreur = $state(false);

  async function charger() {
    try {
      evenements = await api.derniersEvenements(lignes * 3);
      erreur = false;
    } catch {
      erreur = true;
    }
  }
  onMount(() => {
    charger();
    const t = setInterval(charger, 5000);
    return () => clearInterval(t);
  });

  type Ton = 'ok' | 'accent' | 'attention' | 'danger' | 'neutre';
  const GENRES: Record<string, { nom: string; ton: Ton }> = {
    solde: { nom: 'Solde', ton: 'ok' },
    lieu: { nom: 'Arrivée', ton: 'accent' },
    lieu_inventaire: { nom: 'Inventaire ouvert', ton: 'neutre' },
    mission_suivie: { nom: 'Mission suivie', ton: 'accent' },
    contrat_accepte: { nom: 'Contrat accepté', ton: 'accent' },
    objectif_nouveau: { nom: 'Nouvel objectif', ton: 'accent' },
    objectif_termine: { nom: 'Objectif rempli', ton: 'ok' },
    mission_terminee: { nom: 'Mission terminée', ton: 'ok' },
    quantum_route: { nom: 'Route calculée', ton: 'accent' },
    quantum_arrivee: { nom: 'Fin du saut', ton: 'accent' },
    achat_marchandise: { nom: 'Achat', ton: 'attention' },
    vente_marchandise: { nom: 'Vente', ton: 'ok' },
    achat_boutique: { nom: 'Achat en boutique', ton: 'attention' },
    transaction_refusee: { nom: 'Transaction refusée', ton: 'danger' },
    juridiction: { nom: 'Juridiction', ton: 'neutre' },
    armistice: { nom: 'Armistice', ton: 'ok' },
    espace_surveille: { nom: 'Espace surveillé', ton: 'neutre' },
    vaisseau_quitte: { nom: 'Commandes quittées', ton: 'neutre' },
    plan_recu: { nom: 'Plan reçu', ton: 'ok' },
    entree_univers: { nom: "Entrée dans l'univers", ton: 'accent' },
    action_envoyee: { nom: 'Action envoyée', ton: 'neutre' },
  };
  // Trop techniques pour une ligne de bord : ils restent dans le journal complet.
  const TUS = new Set(['version_jeu', 'branche_jeu']);

  function detail(e: EvenementJournal): string {
    const d = e.donnees;
    if (e.genre === 'solde') return typeof d.ecart === 'number' ? `${formatEcart(d.ecart)} aUEC` : '';
    if (e.genre === 'lieu' && Array.isArray(d.chemin)) return String(d.chemin.at(-1) ?? '');
    const textes = Object.values(d).filter((x): x is string | number => (typeof x === 'string' && x !== '' && !/^[0-9a-f-]{20,}$/i.test(x)) || typeof x === 'number');
    return textes.slice(0, 2).join(', ');
  }
  function depuis(ms: number, maintenant: number): string {
    const s = Math.max(0, Math.round((maintenant - ms) / 1000));
    if (s < 60) return `${s} s`;
    if (s < 3600) return `${Math.floor(s / 60)} min`;
    if (s < 86400) return `${Math.floor(s / 3600)} h`;
    return `${Math.floor(s / 86400)} j`;
  }
  const visibles = $derived(evenements.filter((e) => !TUS.has(e.genre)).slice(0, lignes));
</script>

<Tuile etiquette="Journal" icone="journal" note={visibles.length ? 'derniers événements' : null}>
  {#if visibles.length}
    <ul>
      {#each visibles as e (e.id)}
        {const g = $derived(GENRES[e.genre] ?? { nom: e.genre.replaceAll('_', ' '), ton: 'neutre' as Ton })}
        <li class={g.ton}>
          <time>{e.ts_ms ? depuis(e.ts_ms, horloge.maintenant) : ''}</time>
          <span><b>{g.nom}</b>{#if detail(e)}<em>{detail(e)}</em>{/if}</span>
        </li>
      {/each}
    </ul>
  {:else}
    <span class="c-vide">{erreur ? 'Journal illisible pour le moment.' : "Rien pour l'instant. Les arrivées, sauts, contrats et gains s'inscrivent ici au fil du jeu."}</span>
  {/if}
</Tuile>

<style>
  ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 4px; min-height: 0; overflow: hidden; }
  li { display: grid; grid-template-columns: 46px 1fr; align-items: center; gap: 10px; min-height: 34px; padding: 0 10px; border-left: 2px solid rgba(140, 185, 255, 0.25); font-size: var(--t-mini); }
  time { color: var(--c-texte-doux); font-variant-numeric: tabular-nums; white-space: nowrap; }
  li span { min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  b { font-weight: 600; color: var(--c-texte-fort); }
  em { margin-left: 7px; font-style: normal; color: var(--c-texte-doux); }
  .ok { border-left-color: var(--c-ok); }
  .accent { border-left-color: var(--c-accent); }
  .attention { border-left-color: var(--c-attention); }
  .danger { border-left-color: var(--c-danger); background: var(--c-danger-fond); }
</style>
