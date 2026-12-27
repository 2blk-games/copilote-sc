<script lang="ts">
  // Ce qui se règle hors de l'app : le pilote de la carte, DLSS, et ReShade en dernier, facultatif.
  // L'app guide et vérifie ; elle ne télécharge ni n'installe rien.
  import { openUrl } from '@tauri-apps/plugin-opener';
  import { Alerte, Pastille } from '@copilote/ui';
  import { outilsPour } from '@copilote/graphismes';
  import { api } from '../lib/api';
  import { graphismes as g, paquet } from '../lib/graphismes.svelte';

  const m = $derived(g.vue?.materiel ?? null);
  const outils = $derived(outilsPour(paquet, m?.carte ?? null));
  const plafond = $derived(g.diagnostic.plafond);
  const reshade = $derived(g.vue?.reshade ?? null);
  const r = paquet.reshade;
  const aEviter = $derived(!!reshade?.version && r.versions_a_eviter.some((v) => reshade.version!.startsWith(v)));
  const directx = $derived(!!m && !m.vulkan);
  const suivi = $derived(!reshade ? [] : [
    { nom: 'Installé pour Star Citizen', fait: true, sinon: '' },
    { nom: 'Démarré avec le jeu', fait: reshade.demarre, sinon: 'Lance le jeu une fois' },
    { nom: 'Effets du préréglage trouvés', fait: reshade.effets, sinon: "Relance l'installeur et coche SweetFX" },
    { nom: 'Préréglage du Copilote chargé', fait: reshade.prereglage, sinon: 'Choisis-le en haut du menu de ReShade, ou garde le tien' },
  ]);
  let prereglage = $state('');

  const site = (url: string) => new URL(url).hostname.replace(/^www\./, '');
  async function preparer() {
    try { prereglage = await api.preparerPresetGraphismes(); } catch (e) { g.erreur = String(e); }
  }
</script>

{#if !outils.length}<Alerte>{m ? 'Pas de conseil propre à ta carte graphique pour l\'instant.' : 'Lance le jeu une fois : l\'app saura quelle carte graphique tu as, et montrera les étapes qui la concernent.'}</Alerte>{/if}

<p class="doux">Tout est facultatif ici, et l'app ne change rien elle-même : les étapes s'adaptent à ta carte graphique.</p>

<div class="grille">
  {#each outils as o (o.id)}
    <section class="c-plaque">
      <header><h2>{o.nom}</h2>
        {#if o.id.startsWith('cadence') && plafond}<Pastille ton="accent">Limite conseillée : {plafond}</Pastille>
        {:else if o.id.startsWith('cadence') && !g.diagnostic.bilan}<Pastille>Limite connue après une partie</Pastille>
        {:else if o.id === 'dlss' && m?.dlssDemarre}<Pastille ton="ok">A démarré dans ta dernière partie</Pastille>{/if}</header>
      <p>{o.pourquoi}</p>
      <ol>{#each (g.choix.ecranVariable === false && o.etapes_ecran_fixe) || o.etapes as e (e)}<li>{e}</li>{/each}</ol>
      <p class="doux">{o.reserve}</p>
      <button type="button" class="lien" onclick={() => openUrl(o.source)}>Source : {site(o.source)}</button>
    </section>
  {/each}

  <section class="c-plaque reshade">
    <header><h2>ReShade</h2>
      {#if reshade}<Pastille ton={aEviter ? 'attention' : 'ok'}>Installé{reshade.version ? `, ${reshade.version}` : ''}</Pastille>{:else}<Pastille>Facultatif</Pastille>{/if}</header>
    <p>ReShade retouche l'image finie : netteté, couleurs, contraste. Il ne fait pas gagner d'images par seconde, il en coûte un peu. À garder pour la fin, une fois le jeu fluide.</p>
    <Alerte>À tes risques : CIG n'a pas publié de texte qui l'autorise, et aucun essai n'est confirmé en 5.0. Des joueurs l'ont utilisé en 4.10 avec la version {r.version_conseillee} ; la {r.versions_a_eviter.join(', ')} y faisait planter le jeu. Le site propose maintenant la {r.version_du_site}, qui corrige plusieurs défauts de Vulkan, sans témoignage avec Star Citizen. Si l'anti-triche ou le jeu se plaint, retire-le.</Alerte>
    {#if aEviter}<Alerte ton="attention">Tu as la {reshade?.version}, celle qui faisait planter le jeu en 4.10. Si le jeu ne démarre plus, remplace-la par la {r.version_conseillee}.</Alerte>{/if}
    {#if reshade}
      <ul class="suivi" aria-label="Où en est ReShade">
        {#each suivi as s (s.nom)}<li class={{ fait: s.fait }}><span aria-hidden="true">{s.fait ? '✓' : '○'}</span><span>{s.nom}<small>{s.fait ? 'Fait' : s.sinon}</small></span></li>{/each}
      </ul>
    {/if}
    <div class="deux">
      <div>
        <h3>L'installer</h3>
        <ol>
          <li>Prépare le préréglage ci-dessous : son dossier s'ouvre, garde-le sous la main.</li>
          <li>Ferme le jeu, puis télécharge ReShade depuis son site officiel, en version standard, sans add-on.</li>
          <li>Dans son installeur, choisis <code>StarCitizen.exe</code>, dans le dossier <code>Bin64</code> du jeu, puis {directx ? 'DirectX 10/11/12' : 'Vulkan'}.{#if !directx}{' '}Windows demande ton accord : en Vulkan, ReShade s'installe pour tout le PC et se charge aussi dans tes autres jeux Vulkan.{/if}</li>
          <li>À la page des effets, clique sur « Browse » et choisis <code>{r.prereglage.nom}</code> : l'installeur coche seul les effets qu'il lui faut. Sinon, coche SweetFX.</li>
          <li>Lance le jeu. Un bandeau de ReShade s'affiche en haut de l'écran ; la touche Début ouvre son menu, où tu règles la force de chaque effet.</li>
          <li>Reviens ici : l'app vérifie chaque point. Puis fais un essai avant et après dans la vue Mesures.</li>
        </ol>
        <div class="gestes">
          <button type="button" onclick={preparer}>Préparer le préréglage</button>
          <button type="button" onclick={() => openUrl(r.telechargement)}>Télécharger la {r.version_conseillee}</button>
          <button type="button" onclick={() => openUrl(r.site)}>Ouvrir le site de ReShade</button>
        </div>
        {#if prereglage}<p class="doux" role="status">Préréglage écrit dans <code>{prereglage}</code>. Un peu de netteté et de couleur, à ajuster à ton goût. Il n'a pas encore été essayé en jeu.</p>{/if}
      </div>
      <div>
        <h3>Le retirer</h3>
        <p>Relance son installeur, choisis le jeu et {directx ? 'DirectX' : 'Vulkan'}, puis la désinstallation.{#if !directx}{' '}À partir de la version 6.9, le retrait de la partie commune à tous les jeux Vulkan est une option à part : prends-la aussi si aucun autre jeu ne s'en sert.{/if} L'app ne supprime rien elle-même.</p>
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
  .suivi { list-style: none; padding: 0; margin: var(--e-4) 0 0; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: var(--e-3); }
  .suivi li { display: flex; gap: var(--e-2); color: var(--c-texte-doux); }
  .suivi li.fait { color: var(--c-texte-fort); }
  .suivi small { display: block; color: var(--c-texte-doux); font-size: var(--t-petit); }
  code { overflow-wrap: anywhere; color: var(--c-texte-fort); }
</style>
