<script lang="ts">
  // La version d'un outil de joystick : celle du PC, la dernière sortie, et comment passer de l'une à l'autre
  // sans perdre son profil. Un avis et un lien : l'app n'installe rien (ADR 0040).
  import { openUrl } from '@tauri-apps/plugin-opener';
  import { formatJour } from '@copilote/ui';
  import { api } from '../lib/api';
  import { nomFichier } from './constats';
  import { lancement as l } from './etat.svelte';
  import { messageDe, type Agir } from './sequence';
  import { OUTILS_SUIVIS, type OutilSuivi } from './versions';

  let { outil, agir }: { outil: OutilSuivi; agir: Agir } = $props();
  const fiche = $derived(OUTILS_SUIVIS[outil]);
  const a = $derived(l.avis(outil));
  const depassee = $derived(a?.etat === 'nouvelle' || a?.etat === 'recente');
  const tue = $derived(!!a?.derniere && l.reglages.versionsTues[outil] === a.derniere);
  const profil = $derived(outil === 'gremlin' ? (l.gremlin?.choisi ?? null) : null);

  let copie = $state('');
  async function copierProfil() {
    const nom = `${nomFichier(profil!)} (avant ${a!.derniere})`;
    try {
      await api.lancementCopierProfil(profil!, nom);
      copie = `Copie faite : « ${nom} ».`;
      await l.lireGremlin();
    } catch (e) { copie = messageDe(e); }
  }
</script>

{#if a}
  <div class="version">
    <div class="ligne">
      <span class="c-mot">Version</span>
      <strong>{a.installee ?? 'inconnue'}</strong>
      <span class={['phrase', { 'c-ton-ok': a.etat === 'a_jour' }]} role="status">{l.demandeVersions === 'attente' ? 'Demande à GitHub…' : l.demandeVersions === 'echec' && !a.derniere ? 'GitHub n\'a pas répondu.' : a.phrase}</span>
      <button type="button" class="lien" disabled={l.demandeVersions === 'attente'} title={l.publiees.le ? `Dernière demande le ${formatJour(l.publiees.le)}` : undefined} onclick={() => l.chercherVersions(true)}>Vérifier la version</button>
    </div>
    {#if depassee && !tue}
      {#if a.apporte.length}<p>Depuis la tienne : {a.apporte.join(', ')}.</p>{/if}
      {#each a.attention as t (t)}<p class="c-ton-attention">{t}</p>{/each}
      {#if a.etat === 'nouvelle'}
        {#if outil === 'gremlin'}
          <ol>
            <li><span>Garde ton profil de côté.</span> {#if profil}<button type="button" class="petit" onclick={copierProfil}>Copier mon profil</button>{/if}{#if copie}<span class="c-legende" role="status">{copie}</span>{/if}</li>
            <li><span>Décompresse la {a.derniere} dans un dossier neuf, sans effacer l'ancien.</span> <button type="button" class="petit" onclick={() => openUrl(fiche.page)}>Page de téléchargement</button></li>
            <li><span>Montre au Copilote le nouveau programme : il l'autorise dans HidHide si tes sticks y sont cachés, et rouvre Gremlin s'il était ouvert.</span> <button type="button" class="petit" onclick={() => agir(() => l.changerGremlin())}>Choisir le programme</button></li>
          </ol>
          <p class="c-legende">Tant que ce n'est pas fait, HidHide cache tes sticks au nouveau Gremlin et le jeu ne reçoit rien. Pour revenir en arrière, remontre au Copilote l'ancien programme.</p>
        {:else}
          <p>HidHide est un pilote de Windows : son installeur peut demander de redémarrer le PC. <button type="button" class="petit" onclick={() => openUrl(fiche.page)}>Page de téléchargement</button></p>
        {/if}
      {/if}
      <div class="ligne">
        <button type="button" class="lien" onclick={() => openUrl(fiche.notes)}>Ce que change chaque version</button>
        {#if a.etat === 'nouvelle'}<button type="button" class="lien" onclick={() => l.taire(outil, a.derniere)}>Ne plus me parler de la {a.derniere}</button>{/if}
      </div>
    {:else if tue}
      <p class="c-legende">Tu as choisi de rester sur ta version. <button type="button" class="lien" onclick={() => l.taire(outil, null)}>Revoir l'avis</button></p>
    {/if}
  </div>
{/if}

<style>
  .version { display: flex; flex-direction: column; gap: var(--e-3); padding-bottom: 16px; border-bottom: 1px solid var(--c-trait); }
  .ligne { display: flex; flex-wrap: wrap; align-items: baseline; gap: 6px 12px; }
  .ligne strong { font-size: var(--t-titre); font-stretch: var(--etroit); font-weight: 600; color: var(--c-texte-fort); font-variant-numeric: tabular-nums; }
  .phrase { flex: 1 1 200px; min-width: 0; }
  .ligne .lien { padding-inline: 0; }
  p { margin: 0; line-height: 1.5; }
  ol { margin: 0; padding: 0 0 0 1.3em; display: flex; flex-direction: column; gap: 10px; line-height: 1.5; }
  li > span:first-child { margin-right: 8px; }
</style>
