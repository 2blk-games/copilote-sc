<script lang="ts">
  // Paramètres › Versions : la version installée, le canal suivi, et ce qui attend encore un essai (ADR 0037).
  import { openUrl } from '@tauri-apps/plugin-opener';
  import { Pastille } from '@copilote/ui';
  import VersionApp from '../composants/VersionApp.svelte';
  import { apportsDe, NOUVEAUTES, ranger, TABLEAU, type Nouveaute } from '../lib/nouveautes';
  import { reglages } from '../lib/reglages.svelte';
  import { choisirEssais, revenirPublique, version } from '../lib/version.svelte';

  const essais = $derived(reglages.versionsTest === true);
  const enEssai = $derived(version.construction.canal === 'essai');
  const listes = $derived(ranger(NOUVEAUTES, version.numero));
  const groupes = $derived([
    { nom: 'Nouveau dans cette version de test', fiches: listes.neuves },
    { nom: 'Encore à essayer', fiches: listes.attente },
  ].filter((g) => g.fiches.length));
  const apports = $derived(apportsDe(NOUVEAUTES, version.numero));
  const origine = (f: Nouveaute) => (f.publie_dans ? `Depuis la ${f.publie_dans}` : f.version_test ? `Depuis l'essai ${f.version_test.split('-essai.')[1]}` : '');
</script>

<div class="colonnes">
  <div>
    <VersionApp />
    <section aria-label="Versions de test">
      <h2>Versions de test</h2>
      <label class="case"><input type="checkbox" checked={essais} disabled={version.etat.genre === 'verification'} onchange={(ev) => choisirEssais(ev.currentTarget.checked)} /> Recevoir les versions de test</label>
      <p class="doux">Elles apportent les nouveautés avant tout le monde, avec des défauts possibles. La version publique ne reçoit que ce qui a été confirmé. Tes réglages et ton journal servent aux deux, et une copie en est gardée à ton premier passage en test.</p>
      {#if enEssai}<button type="button" disabled={version.etat.genre === 'verification'} onclick={revenirPublique}>Revenir à la version publique</button>{/if}
    </section>
  </div>
  <div>
    {#if essais || enEssai}
      <section class="avis" aria-label="Donner un avis">
        <p>Essaie, puis dis « Ça marche » ou « Ça ne va pas » sur le tableau de bord. Ce qui marche passe dans la prochaine version publique.</p>
        <button type="button" class="principal" onclick={() => openUrl(TABLEAU)}>Donner mon avis</button>
      </section>
      {#each groupes as g (g.nom)}
        <section aria-label={g.nom}>
          <h2>{g.nom} <span class="doux">{g.fiches.length}</span></h2>
          <ul>
            {#each g.fiches as f (f.id)}
              <li>
                <details>
                  <summary><strong>{f.titre}</strong>{#if f.corriger}<Pastille ton="attention">À corriger</Pastille>{:else if g.fiches === listes.attente}<span class="doux">{origine(f)}</span>{/if}</summary>
                  <p>{f.resume}</p>
                  {#if f.corriger}<p class="c-ton-attention">Ton retour : {f.corriger}</p>{/if}
                  <p class="doux">Pour l'essayer</p>
                  <ol>{#each f.etapes as e, i (i)}<li>{e}</li>{/each}</ol>
                </details>
              </li>
            {/each}
          </ul>
        </section>
      {:else}
        <section><h2>Rien à essayer</h2><p class="doux">Toutes les nouveautés de cette version sont confirmées.</p></section>
      {/each}
      {#if listes.confirmees.length}
        <section aria-label="Confirmé">
          <h2>Confirmé, dans la prochaine version publique <span class="doux">{listes.confirmees.length}</span></h2>
          <ul>{#each listes.confirmees as f (f.id)}<li><strong>{f.titre}</strong></li>{/each}</ul>
        </section>
      {/if}
    {:else}
      <section aria-label="Nouveautés">
        <h2>Nouveautés de cette version</h2>
        {#if apports.length}
          <ul>{#each apports as f (f.id)}<li><strong>{f.titre}</strong><p>{f.resume}</p></li>{/each}</ul>
        {:else}
          <p class="doux">Le détail de chaque version est sur GitHub.</p>
          <button type="button" class="lien" onclick={() => openUrl('https://github.com/2blk-games/copilote-sc/releases')}>Notes des versions</button>
        {/if}
      </section>
    {/if}
  </div>
</div>

<style>
  .colonnes { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(520px, 100%), 1fr)); gap: 0 var(--e-4); align-items: start; }
  .colonnes > div { min-width: 0; }
  section { background: var(--plaque); box-shadow: var(--ombre-plaque); border-radius: var(--r-grand); padding: var(--e-4) var(--e-5); margin-bottom: var(--e-4); }
  .avis { display: flex; align-items: center; justify-content: space-between; gap: var(--e-4); }
  .avis p { margin: 0; }
  .avis button { white-space: nowrap; }
  h2 { font-size: var(--t-fort); margin: 0 0 var(--e-2); }
  .doux { color: var(--c-texte-doux); font-weight: 400; }
  .case { display: flex; align-items: center; gap: var(--e-3); min-height: var(--cible, 44px); cursor: pointer; }
  ul { list-style: none; margin: 0; padding: 0; }
  ul > li { border-top: 1px solid var(--c-trait); padding: var(--e-3) 0; }
  li p { margin: 4px 0 0; }
  summary { display: flex; align-items: center; justify-content: space-between; gap: var(--e-3); cursor: pointer; }
  summary strong { flex: 1; }
  details[open] summary { margin-bottom: var(--e-2); }
  strong { font-weight: 600; color: var(--c-texte-fort); }
  ol { margin: 4px 0 0; padding-left: 1.4em; }
  ol li + li { margin-top: 4px; }
</style>
