<script lang="ts">
  // La liste d'avant départ : ce qu'on oublie une fois sur deux. Le joueur l'écrit à sa façon.
  import { Tuile } from '@copilote/ui';
  import { carnet, enregistrerCarnet, nouvelId } from '../lib/session.svelte';

  let nouveau = $state('');
  let modifier = $state(false);
  const faits = $derived(carnet.depart.filter((p) => p.fait).length);
  const pret = $derived(carnet.depart.length > 0 && faits === carnet.depart.length);

  function ajouter(e: SubmitEvent) {
    e.preventDefault();
    const texte = nouveau.trim();
    if (!texte) return;
    carnet.depart.push({ id: nouvelId(), texte, fait: false });
    nouveau = '';
    enregistrerCarnet();
  }
  function retirer(id: string) {
    carnet.depart = carnet.depart.filter((p) => p.id !== id);
    enregistrerCarnet();
  }
  function monter(i: number) {
    if (i <= 0) return;
    [carnet.depart[i - 1], carnet.depart[i]] = [carnet.depart[i], carnet.depart[i - 1]];
    enregistrerCarnet();
  }
  function toutDecocher() {
    for (const p of carnet.depart) p.fait = false;
    enregistrerCarnet();
  }
</script>

<div class="colonne">
  <Tuile etiquette="Avant de partir" icone="fait" ton={pret ? 'voix' : 'neutre'} note={`${faits} sur ${carnet.depart.length}`}>
    {#snippet outils()}
      <button type="button" class="petit" onclick={toutDecocher} disabled={!faits}>Tout décocher</button>
      <button type="button" class="petit" onclick={() => (modifier = !modifier)}>{modifier ? 'Terminer' : 'Modifier la liste'}</button>
    {/snippet}
    <div class="c-barre ok" style:--p={carnet.depart.length ? (faits / carnet.depart.length) * 100 : 0}><i></i></div>
    <ul>
      {#each carnet.depart as p, i (p.id)}
        <li class={{ fait: p.fait }}>
          {#if modifier}
            <input type="text" bind:value={p.texte} onchange={enregistrerCarnet} aria-label="Texte du point" />
            <button type="button" class="petit" onclick={() => monter(i)} disabled={i === 0}>Monter</button>
            <button type="button" class="petit" onclick={() => retirer(p.id)}>Retirer</button>
          {:else}
            <label><input type="checkbox" bind:checked={p.fait} onchange={enregistrerCarnet} /><span>{p.texte}</span></label>
          {/if}
        </li>
      {:else}
        <li class="c-vide">La liste est vide : ajoute ce que tu veux vérifier avant chaque sortie.</li>
      {/each}
    </ul>
    <form onsubmit={ajouter}>
      <input type="text" bind:value={nouveau} placeholder="Ajouter un point, par exemple : prévenir l'équipage du lieu de rendez-vous" maxlength="120" />
      <button type="submit" disabled={!nouveau.trim()}>Ajouter</button>
    </form>
    {#if pret}<strong class="c-ton-ok">Tout est coché : bon vol.</strong>{/if}
  </Tuile>
</div>

<style>
  .colonne { max-width: 760px; }
  ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; }
  li { display: flex; align-items: center; gap: var(--e-2); min-height: 44px; border-bottom: 1px solid rgba(140, 185, 255, 0.1); }
  li label { flex: 1; display: flex; align-items: center; gap: var(--e-3); min-height: 44px; cursor: pointer; }
  li.fait span { color: var(--c-texte-doux); text-decoration: line-through; }
  li input[type='text'] { flex: 1; min-width: 0; }
  form { display: flex; gap: var(--e-2); }
  form input { flex: 1; min-width: 0; }
</style>
