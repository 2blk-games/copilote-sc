<script lang="ts">
  // Ce qui se règle hors de l'app : le pilote de la carte, DLSS, et ReShade en dernier, facultatif.
  // L'app guide et vérifie ; elle ne télécharge ni n'installe rien.
  import { openUrl } from '@tauri-apps/plugin-opener';
  import { Alerte, Pastille } from '@copilote/ui';
  import { marque } from '@copilote/graphismes';
  import { api } from '../lib/api';
  import { graphismes as g, paquet } from '../lib/graphismes.svelte';

  const m = $derived(g.vue?.materiel ?? null);
  const outils = $derived(paquet.outils.filter((o) => o.marques.includes(marque(m?.carte ?? null))));
  const plafond = $derived(g.diagnostic.plafond);
  const reshade = $derived(g.vue?.reshade ?? null);
  const r = paquet.reshade;
  const aEviter = $derived(!!reshade?.version && r.versions_a_eviter.some((v) => reshade.version!.startsWith(v)));
  let prereglage = $state('');

  const site = (url: string) => new URL(url).hostname.replace(/^www\./, '');
  async function preparer() {
    try { prereglage = await api.preparerPresetGraphismes(); } catch (e) { g.erreur = String(e); }
  }
</script>

{#if !outils.length}<Alerte>{m ? 'Pas de conseil propre à ta carte graphique pour l\'instant.' : 'Lance le jeu une fois : l\'app saura quelle carte graphique tu as, et montrera les étapes qui la concernent.'}</Alerte>{/if}

<div class="grille">
  {#each outils as o (o.id)}
    <section class="c-plaque">
      <header><h2>{o.nom}</h2>
        {#if o.id.startsWith('cadence') && plafond}<Pastille ton="accent">Limite conseillée : {plafond}</Pastille>
        {:else if o.id === 'dlss' && m?.dlssDemarre}<Pastille ton="ok">A démarré dans ta dernière partie</Pastille>{/if}</header>
      <p>{o.pourquoi}</p>
      <ol>{#each o.etapes as e (e)}<li>{e}</li>{/each}</ol>
      <p class="doux">{o.reserve}</p>
      <button type="button" class="lien" onclick={() => openUrl(o.source)}>Source : {site(o.source)}</button>
    </section>
  {/each}

  <section class="c-plaque reshade">
    <header><h2>ReShade</h2>
      {#if reshade}<Pastille ton={aEviter ? 'attention' : 'ok'}>Installé{reshade.version ? `, ${reshade.version}` : ''}</Pastille>{:else}<Pastille>Facultatif</Pastille>{/if}</header>
    <p>ReShade retouche l'image finie : netteté, couleurs, contraste. Il ne fait pas gagner d'images par seconde, il en coûte un peu. À garder pour la fin, une fois le jeu fluide.</p>
    <Alerte>À tes risques : CIG n'a pas publié de texte qui l'autorise, et aucun essai n'est confirmé en 5.0. Des joueurs l'ont utilisé en 4.10 avec la version {r.version_conseillee} ; la {r.versions_a_eviter.join(', ')} y faisait planter le jeu. Si l'anti-triche ou le jeu se plaint, retire-le.</Alerte>
    <div class="deux">
      <div>
        <h3>L'installer</h3>
        <ol>
          <li>Ferme le jeu, puis va sur le site officiel et prends la version standard, sans « add-on ».</li>
          <li>Dans son installeur, choisis <code>StarCitizen.exe</code>, dans le dossier <code>Bin64</code> du jeu, puis {m && !m.vulkan ? 'DirectX 10/11/12' : 'Vulkan'}.</li>
          <li>Coche seulement le paquet d'effets SweetFX : il contient les deux effets du préréglage.</li>
          <li>Prépare le préréglage ici, puis choisis ce fichier dans ReShade, en jeu, avec la touche Début.</li>
          <li>Fais un essai avant et après dans la vue Mesures.</li>
        </ol>
        <div class="gestes">
          <button type="button" onclick={() => openUrl(r.site)}>Ouvrir le site de ReShade</button>
          <button type="button" onclick={preparer}>Préparer le préréglage</button>
        </div>
        {#if prereglage}<p class="doux" role="status">Préréglage écrit dans <code>{prereglage}</code>. Un peu de netteté et de couleur, à ajuster à ton goût. Il n'a pas encore été essayé en jeu.</p>{/if}
      </div>
      <div>
        <h3>Le retirer</h3>
        <p>Relance son installeur, choisis le jeu, puis la désinstallation. L'app ne supprime rien elle-même.</p>
        {#if reshade}
          <p>Dans le dossier <code>Bin64</code> du jeu, il a laissé :</p>
          <ul>{#each reshade.fichiers as f (f)}<li><code>{f}</code></li>{/each}</ul>
        {:else}<p class="doux">Rien de ReShade dans le dossier du jeu.</p>{/if}
      </div>
    </div>
    <button type="button" class="lien" onclick={() => openUrl(r.source)}>Source : témoignages sur {site(r.source)}</button>
  </section>
</div>

<style>
  .grille { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(560px, 100%), 1fr)); gap: var(--e-4); align-items: stretch; }
  section { padding: var(--e-4) var(--e-5); }
  .reshade { grid-column: 1 / -1; }
  header { display: flex; align-items: center; justify-content: space-between; gap: var(--e-3); }
  h2 { font-size: var(--t-fort); margin: 0; }
  h3 { font-size: var(--t-corps); margin: 0 0 var(--e-2); }
  p { max-width: 95ch; }
  ol, ul { margin: var(--e-3) 0; padding-left: 1.3em; display: grid; gap: var(--e-2); }
  .doux { color: var(--c-texte-doux); font-size: var(--t-petit); }
  .deux { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(420px, 100%), 1fr)); gap: var(--e-5); margin-top: var(--e-4); }
  .gestes { display: flex; flex-wrap: wrap; gap: var(--e-3); margin-bottom: var(--e-3); }
  code { overflow-wrap: anywhere; color: var(--c-texte-fort); }
</style>
