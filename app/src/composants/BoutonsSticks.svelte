<script lang="ts">
  // Paramètres › Pages sur les sticks : un bouton par page, et un interrupteur pour tout couper.
  import { BOUTONS } from '../lib/boutons';
  import { lecture } from '../lib/boutons.svelte';
  import { utilise } from '../lib/outils';
  import { nomRaccourci, toucheRaccourci } from '../lib/raccourcis';
  import { enregistrer, reglages } from '../lib/reglages.svelte';
  import BoutonStick from './BoutonStick.svelte';

  const lignes = BOUTONS.filter((b) => !b.ailleurs);
  const changes = $derived(lignes.some((b) => reglages.boutons.choix[b.id] !== undefined));
  const touche = $derived(toucheRaccourci('copilote', reglages.raccourcis));
  function origine() {
    reglages.boutons.choix = Object.fromEntries(Object.entries(reglages.boutons.choix).filter(([id]) => !lignes.some((b) => b.id === id)));
    enregistrer();
  }
</script>

{#if utilise(reglages.outils, 'sticks')}
  <section>
    <h2>Pages sur les sticks</h2>
    <p class="doux">Une page se pose sur le jeu sans lui prendre le clavier : tu continues de piloter. Le même bouton la referme. {#if touche}Pour cliquer ou taper dedans : {nomRaccourci(touche)}.{/if}</p>
    <label class="case"><input type="checkbox" bind:checked={reglages.boutons.actif} onchange={enregistrer} /> Lire ces boutons pendant le jeu</label>
    {#if lecture.erreur}<p class="c-ton-danger" role="alert">Les sticks ne peuvent pas être lus. {lecture.erreur}</p>{/if}
    <ul class={{ coupe: !reglages.boutons.actif }}>
      {#each lignes as b (b.id)}
        <li>
          <span class="quoi"><b>{b.nom}</b>{#if b.aide}<small>{b.aide}</small>{/if}</span>
          <BoutonStick id={b.id} />
        </li>
      {/each}
    </ul>
    {#if changes}<p><button type="button" onclick={origine}>Remettre les boutons d'origine</button></p>{/if}
    <p class="doux">Le Copilote lit ces boutons lui-même : il ne change ni ton profil Joystick Gremlin ni tes commandes du jeu, et n'envoie rien au jeu.</p>
  </section>
{/if}

<style>
  section { background: var(--plaque); box-shadow: var(--ombre-plaque); border-radius: var(--r-grand); padding: var(--e-4) var(--e-5); margin-bottom: var(--e-4); }
  h2 { font-size: var(--t-fort); margin: 0 0 var(--e-2); }
  .doux { color: var(--c-texte-doux); }
  .case { display: flex; align-items: center; gap: var(--e-2); }
  ul { list-style: none; margin: var(--e-2) 0 0; padding: 0; }
  ul.coupe .quoi { color: var(--c-texte-doux); }
  li { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 0 var(--e-4); padding: var(--e-2) 0; }
  li + li { border-top: 1px solid var(--c-trait); }
  .quoi { display: flex; flex-direction: column; }
  .quoi b { font-weight: 600; }
  .quoi small { color: var(--c-texte-doux); font-size: var(--t-legende); }
</style>
