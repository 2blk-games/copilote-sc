<script lang="ts">
  // Paramètres › Raccourcis en jeu : la touche de chacun, à changer en la pressant.
  import { onDestroy } from 'svelte';
  import { ecran } from '../commandes/etat.svelte';
  import { paquetCommandes } from '../lib/commandes';
  import { lireAppui, nomRaccourci, RACCOURCIS_JEU, toucheRaccourci, usageJeu } from '../lib/raccourcis';
  import { appliquerRaccourcis, refus, suspendreRaccourcis } from '../lib/raccourcis.svelte';
  import { enregistrer, reglages } from '../lib/reglages.svelte';
  import { suivreTouches } from '../lib/touchesJeu.svelte';

  // Les commandes du joueur, pour dire si le jeu se sert déjà de la touche.
  $effect(suivreTouches);

  /** Le raccourci dont on attend la nouvelle touche. */
  let attente: string | null = $state(null);
  let message = $state('');

  const lignes = $derived(RACCOURCIS_JEU.map((r) => {
    const touche = toucheRaccourci(r.id, reglages.raccourcis);
    return { ...r, touche, souci: refus.raisons[r.id] ?? null, jeu: touche ? usageJeu(touche, paquetCommandes.actions, ecran.actuel?.liaisons ?? []) : null };
  }));
  const changes = $derived(Object.keys(reglages.raccourcis).length > 0);

  function attendre(id: string) {
    message = '';
    attente = id;
    void suspendreRaccourcis();
  }
  function finir() {
    if (!attente) return;
    attente = null;
    message = '';
    void appliquerRaccourcis();
  }
  onDestroy(finir);

  function poser(id: string, touche: string) {
    reglages.raccourcis = { ...reglages.raccourcis, [id]: touche };
    enregistrer();
    attente = null;
    message = '';
    void appliquerRaccourcis();
  }
  function presser(e: KeyboardEvent) {
    if (!attente) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.key === 'Escape') return finir();
    const lu = lireAppui(e);
    if (!lu) return;
    if ('refus' in lu) { message = lu.refus; return; }
    const autre = lignes.find((l) => l.id !== attente && l.touche === lu.touche);
    if (autre) { message = `Déjà pris par « ${autre.nom} ».`; return; }
    poser(attente, lu.touche);
  }
  function origine() {
    reglages.raccourcis = {};
    enregistrer();
    void appliquerRaccourcis();
  }
</script>

<svelte:window onkeydowncapture={presser} />

<section>
  <h2>Raccourcis en jeu</h2>
  <p class="doux">Ils marchent pendant que tu joues, sans passer par Alt + Tab. Clique sur une touche pour la changer.</p>
  <label class="case"><input type="checkbox" bind:checked={reglages.auto.raccourcis} onchange={() => { enregistrer(); void appliquerRaccourcis(); }} /> Prendre ces touches pendant que le Copilote est ouvert</label>
  <ul class={{ coupe: !reglages.auto.raccourcis }}>
    {#each lignes as l (l.id)}
      <li>
        <span class="quoi"><b>{l.nom}</b><small>{l.aide}</small></span>
        <span class="reglage">
          <button type="button" class={['touche', { attend: attente === l.id, vide: !l.touche }]} aria-label="Touche de « {l.nom} » : {l.touche ? nomRaccourci(l.touche) : 'aucune'}. Changer"
            onclick={() => (attente === l.id ? finir() : attendre(l.id))} onblur={() => { if (attente === l.id) finir(); }}>
            {attente === l.id ? 'Appuie sur la touche…' : l.touche ? nomRaccourci(l.touche) : 'Aucune'}
          </button>
          <button type="button" class="retirer" disabled={!l.touche} aria-label="Retirer le raccourci « {l.nom} »" title="Retirer" onclick={() => poser(l.id, '')}>×</button>
        </span>
        {#if attente === l.id}
          <p class="note" role="status">{message || 'Échap pour garder la touche actuelle.'}</p>
        {:else if l.souci}
          <p class="note c-ton-danger" role="alert">{l.souci} Choisis-en une autre.</p>
        {:else if l.jeu}
          <p class="note c-ton-attention">{l.jeu}</p>
        {/if}
      </li>
    {/each}
  </ul>
  {#if changes}<p><button type="button" onclick={origine}>Remettre les touches d'origine</button></p>{/if}
  <p class="doux">Alt est celle de gauche : sur un clavier français, celle de droite est Alt Gr. Ces raccourcis n'ouvrent que des fenêtres du Copilote et n'envoient rien au jeu.</p>
</section>

<style>
  section { background: var(--plaque); box-shadow: var(--ombre-plaque); border-radius: var(--r-grand); padding: var(--e-4) var(--e-5); margin-bottom: var(--e-4); }
  h2 { font-size: var(--t-fort); margin: 0 0 var(--e-2); }
  .doux { color: var(--c-texte-doux); }
  ul { list-style: none; margin: 0; padding: 0; }
  ul.coupe .quoi { color: var(--c-texte-doux); }
  .case { display: flex; align-items: center; gap: var(--e-3); min-height: var(--cible, 44px); cursor: pointer; }
  li { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 0 var(--e-4); padding: var(--e-2) 0; }
  li + li { border-top: 1px solid var(--c-trait); }
  .quoi { display: flex; flex-direction: column; }
  .quoi b { font-weight: 600; }
  .quoi small { color: var(--c-texte-doux); font-size: var(--t-legende); }
  .reglage { display: flex; align-items: center; gap: var(--e-2); }
  .touche { min-width: 11em; font-variant-numeric: tabular-nums; }
  .touche.vide { color: var(--c-texte-doux); }
  .touche.attend { outline: 2px solid var(--c-accent); outline-offset: 2px; }
  .retirer { min-width: var(--cible, 44px); padding: 0; background: none; box-shadow: none; color: var(--c-texte-doux); }
  .note { grid-column: 1 / -1; margin: var(--e-1) 0 0; font-size: var(--t-legende); }
</style>
