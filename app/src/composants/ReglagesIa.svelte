<script lang="ts">
  // Réglages de l'assistant IA : la clé API du joueur (gardée dans le coffre de Windows),
  // le modèle, le plafond de dépense du mois et la recherche web.
  import { onMount } from 'svelte';
  import { openUrl } from '@tauri-apps/plugin-opener';
  import { Pastille } from '@copilote/ui';
  import { coutEstime, coutLisible, coutMaximal, MODELES, type Modele } from '@copilote/assistant';
  import { api, type ReglagesIa } from '../lib/api';
  import { chargerIa, ia } from '../lib/assistant.svelte';

  let cle = $state('');
  let message = $state('');
  let plafond = $state(5);

  onMount(async () => {
    await chargerIa();
    if (ia.vue) plafond = ia.vue.reglages.plafondUsd;
  });

  async function garderCle(valeur: string) {
    try {
      ia.vue = await api.iaEnregistrerCle(valeur.trim());
      message = valeur ? 'Clé gardée dans le coffre de Windows. Elle n\'est écrite dans aucun fichier de l\'app.' : 'Clé effacée.';
      cle = '';
    } catch (e) {
      message = String(e);
    }
  }
  async function regler(changement: Partial<ReglagesIa>) {
    if (!ia.vue) return;
    try {
      ia.vue = await api.iaEnregistrerReglages({ ...ia.vue.reglages, ...changement });
      plafond = ia.vue.reglages.plafondUsd;
    } catch (e) {
      message = String(e);
    }
  }
  const crans = Object.entries(MODELES) as [Modele, (typeof MODELES)[Modele]][];
</script>

{#if ia.vue}
  {const v = $derived(ia.vue)}
  <section>
    <h2>Assistant IA</h2>
    <p class="doux">La recherche (Ctrl+K) et les réponses toutes faites sont gratuites et restent sur ton PC. Avec ta clé API Claude, tu peux en plus poser une question libre : elle part seulement quand tu cliques sur « Demander à l'IA », et son coût s'affiche avant et après.</p>

    <div class="pastilles">
      <Pastille ton={v.cle ? 'ok' : 'neutre'}>{v.cle ? 'Clé enregistrée dans le coffre de Windows' : 'Pas de clé : seule la recherche gratuite est active'}</Pastille>
      <Pastille ton={v.resteUsd > 0 ? 'info' : 'danger'}>{coutLisible(v.depenseUsd)} dépensés ce mois-ci sur {coutLisible(v.reglages.plafondUsd)} · {v.questions} question{v.questions > 1 ? 's' : ''}</Pastille>
    </div>

    <div class="ligne">
      <input type="password" bind:value={cle} placeholder={v.cle ? 'Remplacer la clé (sk-ant-…)' : 'Colle ta clé API (sk-ant-…)'} aria-label="Clé API Claude" autocomplete="off" />
      <button type="button" disabled={!cle.trim()} onclick={() => garderCle(cle)}>Garder</button>
      {#if v.cle}<button type="button" onclick={() => garderCle('')}>Effacer</button>{/if}
    </div>
    <p class="doux">La clé se crée dans la <button type="button" class="lien" onclick={() => openUrl('https://platform.claude.com/settings/keys')}>Console Claude</button>. Tu peux aussi y fixer une limite de dépense, en plus du plafond ci-dessous.</p>

    <h3>Modèle</h3>
    <div class="crans" role="radiogroup" aria-label="Modèle">
      {#each crans as [id, m] (id)}
        <button type="button" role="radio" aria-checked={v.reglages.modele === id} class={{ choisi: v.reglages.modele === id }} onclick={() => regler({ modele: id })}>
          <b>{m.cran}</b>
          <span>{m.nom}</span>
          <small>environ {coutLisible(coutEstime(id, v.reglages.web))} la question</small>
        </button>
      {/each}
    </div>
    <p class="doux">Les coûts sont des ordres de grandeur ; le coût réel de chaque réponse est affiché sous elle. Une question s'arrête d'elle-même à {coutMaximal(Infinity)}. Arrêtée ou en erreur, elle peut quand même être comptée : Anthropic facture ce qui a été traité.</p>

    <h3>Garde-fous</h3>
    <label class="case">Plafond par mois
      <input type="number" min="0" max="100" step="1" bind:value={plafond} onchange={() => regler({ plafondUsd: Math.max(0, Number(plafond) || 0) })} aria-label="Plafond de dépense par mois, en dollars" /> $
      <span class="doux">Une fois atteint, l'IA ne répond plus jusqu'au mois suivant.</span>
    </label>
    <label class="case"><input type="checkbox" checked={v.reglages.web} onchange={(e) => regler({ web: e.currentTarget.checked })} />
      Autoriser la recherche web, limitée aux sites vérifiés ci-dessous (au plus 3 recherches par question)</label>
    {#if v.reglages.web}
      <ul class="sites">
        {#each v.sites as s (s.domaine)}
          <li><b>{s.domaine}</b> : {s.fiable_pour}{#if s.limite}{' '}<span class="doux">Limite : {s.limite}</span>{/if}</li>
        {/each}
      </ul>
    {/if}
    <h3>Ce qui part chez Anthropic</h3>
    <p class="doux"><b>Quand tu cliques :</b> ta question (avec les échanges qui précèdent si tu poses une suite), les fiches de données du jeu que l'IA consulte{v.reglages.web ? ', et ses recherches avec les pages des sites autorisés ci-dessus' : ''}.</p>
    <p class="doux"><b>Jamais :</b> ta position, ton vaisseau, ton solde, ton pseudo, tes touches, tes rangs de réputation, Game.log. L'IA ne peut donc pas dire ce qui est le plus proche de toi : la recherche gratuite (Ctrl+K) le fait sur ton PC.</p>
    {#if message}<p class="message">{message}</p>{/if}
  </section>
{/if}

<style>
  section { background: var(--plaque); box-shadow: var(--ombre-plaque); border-radius: var(--r-grand); padding: var(--e-4) var(--e-5); margin-bottom: var(--e-4); }
  h2 { font-size: var(--t-fort); margin: 0 0 var(--e-2); }
  h3 { font-size: var(--t-corps); margin: var(--e-4) 0 var(--e-2); color: var(--c-texte-fort); }
  .doux { color: var(--c-texte-doux); }
  .ligne { display: flex; gap: var(--e-3); margin: var(--e-3) 0 var(--e-2); }
  .ligne input { flex: 1; }
  .pastilles { display: flex; flex-wrap: wrap; gap: var(--e-2); margin-top: var(--e-2); }
  .lien { background: none; border: 0; padding: 0; min-height: 0; color: var(--c-accent-texte); text-decoration: underline; text-underline-offset: 3px; cursor: pointer; box-shadow: none; font: inherit; }
  .crans { display: grid; grid-template-columns: repeat(3, 1fr); gap: var(--e-3); }
  .crans button { display: grid; gap: 2px; text-align: left; padding: var(--e-3) var(--e-4); height: auto; }
  .crans button.choisi { background: var(--c-accent-fond); box-shadow: inset 0 0 0 1px var(--c-accent); }
  .crans b { color: var(--c-texte-fort); }
  .crans small { color: var(--c-texte-doux); }
  .case { display: flex; flex-wrap: wrap; align-items: center; gap: var(--e-3); min-height: var(--cible, 44px); cursor: pointer; }
  .case input[type='number'] { width: 84px; }
  .sites { margin: 0 0 var(--e-3); padding-left: calc(var(--e-5) + 1.2em); color: var(--c-texte); }
  .message { color: var(--c-info-texte); }
</style>
