<script lang="ts">
  // Paramètres › Versions : la version installée, le canal suivi, et ce qui attend encore un essai (ADR 0037).
  import { openUrl } from '@tauri-apps/plugin-opener';
  import { Pastille } from '@copilote/ui';
  import VersionApp from '../composants/VersionApp.svelte';
  import { apportsDe, NOUVEAUTES, ranger, TABLEAU, type Nouveaute } from '../lib/nouveautes';
  import { reglages } from '../lib/reglages.svelte';
  import { nomVersion } from '../lib/version';
  import { changerCanal, confirmerPublique, occupee, version } from '../lib/version.svelte';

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
    <section aria-label="Version suivie">
      <h2>Version suivie</h2>
      <div class="canaux">
        <button type="button" aria-pressed={!essais} disabled={occupee()} onclick={() => { if (essais || enEssai) void changerCanal(false); }}><strong>Publique</strong><span class="doux">Ce qui a été essayé et confirmé.</span></button>
        <button type="button" aria-pressed={essais} disabled={occupee()} onclick={() => { if (!essais) void changerCanal(true); }}><strong>Test</strong><span class="doux">Les nouveautés avant tout le monde, avec des défauts possibles.</span></button>
      </div>
      <div role="status">
        {#if version.aConfirmer}
          <p class="c-ton-attention">La version publique actuelle, la {version.aConfirmer}, n'a pas encore ce bouton. Pour revenir en test, il faudra réinstaller à la main.</p>
          <div class="gestes">
            <button type="button" onclick={confirmerPublique}>Passer quand même en publique</button>
            <button type="button" class="lien" onclick={() => (version.aConfirmer = null)}>Rester en test</button>
          </div>
        {:else if version.installation && !version.installation.echec}
          <p>Installation de la {nomVersion(version.installation.version)}. L'app va se fermer, puis se rouvrir toute seule.</p>
        {:else if version.etat.genre === 'verification'}
          <p class="doux">Recherche de la version…</p>
        {:else if essais && !enEssai && version.etat.genre === 'a_jour'}
          <p>La version publique est la plus récente pour l'instant. La prochaine version de test te sera proposée ici.</p>
        {:else}
          <p class="doux">Clique sur l'autre : elle se télécharge, s'installe et l'app se rouvre. Tes réglages et ton journal te suivent dans les deux sens.</p>
        {/if}
      </div>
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
  .canaux { display: grid; grid-template-columns: 1fr 1fr; gap: var(--e-3); margin-bottom: var(--e-3); }
  .canaux button { display: grid; gap: 4px; align-content: start; justify-items: start; padding: var(--e-3) var(--e-4); text-align: left; white-space: normal; }
  .canaux button[aria-pressed='true'] { border-color: var(--c-accent); box-shadow: inset 0 0 0 1px var(--c-accent); }
  .canaux .doux { font-size: var(--t-legende); }
  .gestes { display: flex; flex-wrap: wrap; align-items: center; gap: var(--e-3); }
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
