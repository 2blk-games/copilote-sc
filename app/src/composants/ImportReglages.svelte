<script lang="ts">
  // Reprendre un fichier de réglages (ADR 0043) : montrer chaque changement avant d'y toucher.
  // Sert dans Paramètres › Sauvegarde et au premier démarrage.
  import { relaunch } from '@tauri-apps/plugin-process';
  import { formatJour } from '@copilote/ui';
  import { ouvrirReglages, photographier, reprendreReglages } from '../lib/partage.svelte';
  import { comparer, type Groupe, type Lu } from '../lib/partage-reglages';

  let { ouvert = $bindable(false), libelle = 'Choisir un fichier' }: { ouvert?: boolean; libelle?: string } = $props();

  let lu = $state.raw<Lu | null>(null);
  let groupes = $state.raw<ReturnType<typeof comparer>>([]);
  let pris = $state<Groupe[]>([]);
  let erreur = $state('');
  let encours = $state(false);

  async function choisir() {
    erreur = '';
    try {
      const r = await ouvrirReglages();
      if (!r) return;
      groupes = comparer(await photographier(), r.fichier);
      pris = groupes.map((g) => g.id);
      lu = r;
      ouvert = true;
    } catch (e) {
      erreur = e instanceof Error ? e.message : String(e);
    }
  }
  function annuler() { lu = null; ouvert = false; erreur = ''; }
  async function appliquer() {
    if (!lu) return;
    encours = true;
    erreur = '';
    try {
      await reprendreReglages(lu.fichier, pris);
      await relaunch();
    } catch (e) {
      erreur = `Réglages non repris : ${e instanceof Error ? e.message : e}`;
      encours = false;
    }
  }
  const total = $derived(groupes.filter((g) => pris.includes(g.id)).reduce((n, g) => n + g.changements.length, 0));
  const jour = $derived(lu && /^\d{4}-\d{2}-\d{2}$/.test(lu.fichier.cree_le) ? formatJour(lu.fichier.cree_le) : '');
</script>

{#if !lu}
  <button type="button" onclick={choisir}>{libelle}</button>
{:else}
  <p class="origine">Fichier {jour ? `du ${jour}` : 'sans date'}{lu.fichier.version ? `, fait avec la version ${lu.fichier.version}` : ''}.</p>
  {#if groupes.length}
    <div class="groupes">
      <div class="tete" aria-hidden="true"><span></span><span>Maintenant</span><span>Après</span></div>
      {#each groupes as g (g.id)}
        <div class={{ groupe: true, laisse: !pris.includes(g.id) }}>
          <label><input type="checkbox" checked={pris.includes(g.id)} onchange={(e) => (pris = e.currentTarget.checked ? [...pris, g.id] : pris.filter((x) => x !== g.id))} /> <b>{g.nom}</b></label>
          <dl>
            {#each g.changements as c (c.champ.id)}
              <div><dt>{c.champ.nom}</dt><dd class="avant"><span class="c-lecteur">maintenant : </span>{c.avant}</dd><dd class="apres"><span class="c-lecteur">après : </span>{c.apres}</dd></div>
            {/each}
          </dl>
        </div>
      {/each}
    </div>
  {:else}
    <p>Tes réglages sont déjà ceux de ce fichier.</p>
  {/if}
  {#if lu.ecartes}<p class="origine">{lu.ecartes > 1 ? `${lu.ecartes} réglages laissés de côté : ta version ne les connaît pas.` : 'Un réglage laissé de côté : ta version ne le connaît pas.'}</p>{/if}
  <div class="gestes">
    {#if groupes.length}<button type="button" class="principal" disabled={!total || encours} onclick={appliquer}>Appliquer et relancer le Copilote</button>{/if}
    <button type="button" disabled={encours} onclick={annuler}>{groupes.length ? 'Annuler' : 'Fermer'}</button>
  </div>
{/if}
{#if erreur}<p class="erreur c-ton-danger" role="alert">{erreur}</p>{/if}

<style>
  .origine { margin: 0 0 var(--e-3); color: var(--c-texte-doux); }
  .groupe { border-top: 1px solid var(--c-trait); padding: var(--e-2) 0 var(--e-3); }
  .groupe label { display: flex; align-items: center; gap: var(--e-3); min-height: var(--cible, 44px); cursor: pointer; }
  b { font-weight: 600; color: var(--c-texte-fort); }
  .laisse dl { opacity: 0.45; }
  dl { margin: 0; }
  .tete, dl > div { display: grid; grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr) minmax(0, 1fr); gap: var(--e-3); padding: 5px 0; }
  .tete { color: var(--c-texte-doux); font-size: var(--t-legende); }
  dt { color: var(--c-texte-doux); }
  dd { margin: 0; overflow-wrap: anywhere; }
  .avant { color: var(--c-texte-doux); }
  .apres { color: var(--c-texte-fort); font-weight: 600; }
  .c-lecteur { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  .gestes { display: flex; flex-wrap: wrap; gap: var(--e-3); margin-top: var(--e-4); }
  .erreur { margin: var(--e-3) 0 0; }
</style>
