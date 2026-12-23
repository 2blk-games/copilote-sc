<script lang="ts">
  // Paramètres : la version installée, d'où elle vient (publiée, essai numéroté) et si une plus récente existe.
  import { openUrl } from '@tauri-apps/plugin-opener';
  import { Pastille, formatJour } from '@copilote/ui';
  import { nomCanal, phraseMaj } from '../lib/version';
  import { verifierMaj, version } from '../lib/version.svelte';

  const c = $derived(version.construction);
  const e = $derived(version.etat);
  const heure = (ms: number | string) => new Date(ms).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  const origine = $derived(
    [c.date ? `Compilée le ${formatJour(c.date)} à ${heure(c.date)}` : '', c.commit ? `commit ${c.commit}` : ''].filter(Boolean).join(', '),
  );
</script>

<section aria-label="Version de l'app">
  <h2>Version</h2>
  <p class="numero">
    <span class="c-n2">{version.numero || '?'}</span>
    <Pastille ton={c.canal === 'publiee' ? 'ok' : c.canal === 'essai' ? 'attention' : 'neutre'}>{nomCanal(c)}</Pastille>
  </p>
  {#if origine}<p class="doux">{origine}.</p>{/if}
  {#if c.canal === 'essai'}
    <p class="doux">Un installeur d'essai ne vient pas par la mise à jour automatique : pour en changer, installe le suivant par-dessus. Son numéro est celui de la préversion sur GitHub.</p>
  {/if}
  <p class={{ etat: true, 'c-ton-accent': e.genre === 'disponible', 'c-ton-attention': e.genre === 'injoignable' }} role="status">
    {phraseMaj(c, e)}{#if e.genre === 'a_jour'}{' '}<span class="doux">Vérifié à {heure(e.vuLe)}.</span>{/if}
  </p>
  <div class="gestes">
    {#if e.genre === 'disponible'}<button type="button" class="principal" onclick={() => (version.bulleFermee = false)}>Voir la mise à jour</button>{/if}
    <button type="button" disabled={e.genre === 'verification'} onclick={verifierMaj}>Chercher une mise à jour</button>
    <button type="button" class="lien" onclick={() => openUrl('https://github.com/2blk-games/copilote-sc/releases')}>Notes des versions</button>
  </div>
</section>

<style>
  section { background: var(--plaque); box-shadow: var(--ombre-plaque); border-radius: var(--r-grand); padding: var(--e-4) var(--e-5); margin-bottom: var(--e-4); }
  h2 { font-size: var(--t-fort); margin: 0 0 var(--e-2); }
  p { margin: 0 0 var(--e-2); }
  .numero { display: flex; align-items: center; gap: var(--e-3); flex-wrap: wrap; margin-bottom: var(--e-3); }
  .doux { color: var(--c-texte-doux); }
  .etat { margin-top: var(--e-3); }
  .gestes { display: flex; flex-wrap: wrap; align-items: center; gap: var(--e-3); margin-top: var(--e-3); }
</style>
