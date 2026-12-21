<script lang="ts">
  // Choisir, installer, couper ou retirer une traduction française du jeu.
  // Le moteur refuse d'écrire tant que le jeu est ouvert ; ici on l'explique et on grise les boutons.
  import { onMount } from 'svelte';
  import { openUrl } from '@tauri-apps/plugin-opener';
  import { Alerte, Pastille } from '@copilote/ui';
  import { api, type VueTraduction } from '../lib/api';

  let vue = $state<VueTraduction | null>(null);
  let message = $state('');
  let occupe = $state('');

  const installee = $derived(vue?.etat.installee ?? null);
  const nomInstallee = $derived(vue?.catalogue.find((t) => t.id === installee?.id)?.nom ?? installee?.id);
  const bloque = $derived(!!occupe || !!vue?.jeuOuvert);

  async function faire(quoi: string, action: () => Promise<VueTraduction>, fini = '') {
    occupe = quoi;
    message = '';
    try {
      vue = await action();
      message = fini;
    } catch (e) {
      message = String(e);
    } finally {
      occupe = '';
    }
  }

  const relire = async () => {
    if (occupe) return;
    try {
      vue = await api.lireTraductions();
    } catch (e) {
      message = String(e);
    }
  };

  onMount(() => {
    relire();
    // Le joueur ferme le jeu puis revient ici : on relit à son retour.
    window.addEventListener('focus', relire);
    return () => window.removeEventListener('focus', relire);
  });

  const nombre = (n: number) => n.toLocaleString('fr-FR');
</script>

<h1>Traduction du jeu</h1>
<p class="doux">Des traductions faites par des joueurs, téléchargées chez leurs auteurs. Un seul fichier est ajouté à côté du jeu, et tout revient comme avant quand tu désinstalles.</p>

{#if vue?.jeuOuvert}<div class="bloc"><Alerte>Star Citizen est ouvert. Ferme-le pour changer de traduction.</Alerte></div>{/if}
{#if message}<div class="bloc"><Alerte>{message}</Alerte></div>{/if}

{#if vue}
  <section class="etat">
    <div>
      <strong>{installee ? nomInstallee : 'Aucune traduction installée par le Copilote'}</strong>
      <div class="pastilles">
        {#if installee}
          <Pastille ton={vue.etat.active ? 'ok' : 'neutre'}>{vue.etat.active ? 'Active' : 'Coupée'}</Pastille>
          {#if installee.version}<Pastille ton="info">{installee.version}</Pastille>{/if}
          {#if vue.etat.jeuMisAJour}<Pastille ton="accent">Le jeu a changé de version : mets-la à jour</Pastille>{/if}
          {#if vue.etat.fichierChange}<Pastille ton="danger">Fichier modifié par un autre outil</Pastille>{/if}
        {:else if vue.etat.langueEnCours}
          <Pastille ton="neutre">Langue déjà réglée ailleurs : {vue.etat.langueEnCours}</Pastille>
        {/if}
      </div>
    </div>
    {#if installee}
      <div class="actions">
        <button type="button" role="switch" aria-checked={vue.etat.active} disabled={bloque}
          onclick={() => faire('bascule', () => api.activerTraduction(!vue!.etat.active), 'Compte au prochain lancement du jeu.')}>
          {vue.etat.active ? 'Couper' : 'Activer'}
        </button>
        <button type="button" disabled={bloque}
          onclick={() => faire('retrait', api.desinstallerTraduction, 'Traduction retirée, tout est comme avant.')}>Désinstaller</button>
      </div>
    {/if}
  </section>

  <div class="cartes">
    {#each vue.catalogue as t (t.id)}
      <section class={{ posee: installee?.id === t.id }}>
        <header>
          <h2>{t.nom}</h2>
          {#if t.recommandee}<Pastille ton="accent">Conseillée</Pastille>{/if}
        </header>
        <p>{t.resume}</p>
        <dl>
          <div><dt>Phrases en français</dt><dd>{t.qualite.phrasesFrPct.toLocaleString('fr-FR')} %</dd></div>
          <div><dt>Textes avec une info perdue</dt><dd>{nombre(t.qualite.textesVariablePerdue)}</dd></div>
          <div><dt>Accents</dt><dd>{t.qualite.accents ? 'Oui' : 'Non'}</dd></div>
        </dl>
        {#if t.pointsFaibles.length}<ul>{#each t.pointsFaibles as f (f)}<li>{f}</li>{/each}</ul>{/if}
        <p class="petit">Mesurée le {new Date(t.qualite.luLe).toLocaleDateString('fr-FR')} pour le jeu {t.qualite.versionJeu}. Par {t.auteurs}. {t.licence}.</p>
        <div class="actions">
          <button type="button" class={{ principal: installee?.id !== t.id }} disabled={bloque}
            onclick={() => faire(t.id, () => api.installerTraduction(t.id), `${t.nom} est en place. Compte au prochain lancement du jeu.`)}>
            {occupe === t.id ? 'Téléchargement…' : installee?.id === t.id ? 'Mettre à jour' : installee ? 'Passer à celle-ci' : 'Installer'}
          </button>
          <button type="button" class="lien" onclick={() => openUrl(t.page)}>Page de l'auteur</button>
        </div>
      </section>
    {/each}
  </div>
  <p class="petit">Dossier du jeu : {vue.dossierJeu}</p>
{/if}

<style>
  h1 { font-size: var(--t-titre); margin: 0 0 var(--e-2); }
  h2 { font-size: var(--t-fort); margin: 0; }
  p { margin: 0; }
  .doux { color: var(--c-texte-doux); max-width: 70ch; margin-bottom: var(--e-4); }
  .petit { color: var(--c-texte-discret); font-size: var(--t-petit); }
  .bloc { margin-bottom: var(--e-4); max-width: 900px; }
  section { background: var(--c-surface); border: 1px solid var(--c-trait); border-radius: var(--r-grand); padding: var(--e-4) var(--e-5); }
  section.posee { border-color: var(--c-ok); }
  .etat { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: var(--e-4); margin-bottom: var(--e-4); }
  .cartes { display: grid; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); gap: var(--e-4); margin-bottom: var(--e-4); }
  .cartes section { display: flex; flex-direction: column; gap: var(--e-3); }
  .cartes .actions { margin-top: auto; }
  header { display: flex; align-items: center; justify-content: space-between; gap: var(--e-3); }
  .pastilles, .actions { display: flex; flex-wrap: wrap; gap: var(--e-2); }
  .pastilles { margin-top: var(--e-2); }
  dl { margin: 0; }
  dl div { display: flex; justify-content: space-between; gap: var(--e-3); padding: var(--e-1) 0; border-bottom: 1px solid var(--c-trait); }
  dt { color: var(--c-texte-doux); }
  dd { margin: 0; font-weight: 600; font-variant-numeric: tabular-nums; }
  ul { margin: 0; padding-left: 1.2em; color: var(--c-texte-doux); }
  button { min-height: var(--cible, 44px); padding: 0 var(--e-4); border-radius: var(--r-moyen); border: 1px solid var(--c-trait-fort); background: var(--c-surface); color: var(--c-texte); cursor: pointer; font: inherit; }
  button:hover:not(:disabled) { border-color: var(--c-accent); }
  button:disabled { opacity: 0.5; cursor: default; }
  .principal { background: var(--c-accent); color: var(--c-sur-accent); border-color: var(--c-accent); font-weight: 600; }
  .lien { background: none; border-color: transparent; text-decoration: underline; }
</style>
