<script lang="ts">
  // Paramètres › Bugs du jeu : toute la liste reconnue par CIG, ce qui te concerne en tête, et les réglages.
  import { openUrl } from '@tauri-apps/plugin-opener';
  import { onMount } from 'svelte';
  import { Pastille, formatJour } from '@copilote/ui';
  import { concerne, THEMES_BUG } from '@copilote/domaine';
  import { enregistrerBugs, listeBugs, masquerBug, paradeDe, reglagesBugs, relecture, relireListe, remontrerBug, situationBugs } from '../lib/bugs.svelte';

  onMount(() => void relireListe());
  let recherche = $state('');
  const plat = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const p = $derived(listeBugs());
  const s = $derived(situationBugs());
  const mots = $derived(plat(recherche).split(/\s+/).filter(Boolean));
  const vus = $derived(p.bugs.filter((b) => mots.every((m) => plat(`${b.titre} ${b.quoi} ${b.parade} ${(b.quand?.vaisseaux ?? []).join(' ')} ${(b.quand?.lieux ?? []).join(' ')}`).includes(m)))
    .map((b) => ({ b, actuel: concerne(b, s), masque: reglagesBugs.masques.includes(b.id) }))
    .sort((x, y) => Number(!!x.b.corrige_le) - Number(!!y.b.corrige_le) || Number(y.actuel) - Number(x.actuel)));
  const groupes = $derived(THEMES_BUG.map((t) => ({ ...t, liste: vus.filter((x) => x.b.theme === t.id) })).filter((g) => g.liste.length));
</script>

<section class="tete c-plaque">
  <div class="phrase">
    <p>{p.bugs.filter((b) => !b.corrige_le).length} bugs que CIG reconnaît dans le jeu {p.version_jeu}, avec la parade quand il y en a une. L'app te prévient au moment où l'un d'eux te concerne.</p>
    <p class="c-legende" role="status">Relue le {formatJour(p.lu_le)} sur la page de CIG du {formatJour(p.page_du)} {relecture.etat === 'encours' ? 'Lecture de la dernière liste…' : relecture.etat === 'erreur' ? "La liste en ligne n'a pas répondu : celle-ci reste valable." : ''}</p>
    <div class="gestes">
      <button type="button" class="petit" onclick={() => openUrl(p.url)}>Ouvrir la page de CIG</button>
      <button type="button" class="petit" disabled={relecture.etat === 'encours'} onclick={() => relireListe(true)}>Relire la liste</button>
    </div>
  </div>
  <div class="reglages">
    <label><input type="checkbox" bind:checked={reglagesBugs.actif} onchange={enregistrerBugs} /><span>Montrer les bugs sur les écrans<small>Missions, Hangar, Carte, Minage et les autres</small></span></label>
    <label><input type="checkbox" bind:checked={reglagesBugs.prevenir} disabled={!reglagesBugs.actif} onchange={enregistrerBugs} /><span>Me prévenir au bon moment<small>Une bulle, une ligne du HUD et la voix si elle est allumée</small></span></label>
    <label><input type="checkbox" bind:checked={reglagesBugs.enLigne} onchange={enregistrerBugs} /><span>Relire la liste en ligne une fois par jour<small>Lue sur la page publique du projet, rien n'est envoyé</small></span></label>
  </div>
</section>

<input class="recherche" type="search" placeholder="Un vaisseau, un lieu, un mot…" aria-label="Chercher un bug" bind:value={recherche} />

<div class="colonnes">
  {#each groupes as g (g.id)}
    <section class="groupe" aria-label={g.nom}>
      <h2>{g.nom}</h2>
      <ul>
        {#each g.liste as { b, actuel, masque } (b.id)}
          <li class={{ masque: masque || b.corrige_le }}>
            <div class="titre"><strong>{b.titre}</strong>
              {#if b.corrige_le}<Pastille ton="ok">Corrigé le {formatJour(b.corrige_le)}</Pastille>{:else if actuel && !masque}<Pastille ton="attention">Te concerne</Pastille>{/if}
              {#if !b.corrige_le}<button type="button" class="petit" aria-label="{masque ? 'Remontrer' : 'Ne plus montrer'} : {b.titre}" onclick={() => (masque ? remontrerBug(b.id) : masquerBug(b.id))}>{masque ? 'Remontrer' : 'Masquer'}</button>{/if}
            </div>
            <p>{b.quoi} <span class="parade">{paradeDe(b)}</span></p>
          </li>
        {/each}
      </ul>
    </section>
  {:else}<p class="c-vide">Aucun bug connu ne correspond.</p>{/each}
</div>

<style>
  .tete { display: grid; grid-template-columns: minmax(0, 1.2fr) minmax(320px, 1fr); gap: var(--e-5); padding: var(--e-4) var(--e-5); margin-bottom: var(--e-4); }
  .phrase p { margin: 0 0 var(--e-2); max-width: 70ch; }
  .gestes { display: flex; gap: var(--e-2); margin-top: var(--e-3); }
  .reglages { display: flex; flex-direction: column; gap: var(--e-3); }
  .reglages label { display: flex; align-items: center; gap: var(--e-3); cursor: pointer; }
  .reglages span { display: flex; flex-direction: column; }
  small { font-size: var(--t-mini); color: var(--c-texte-doux); }
  .recherche { width: min(420px, 100%); margin-bottom: var(--e-4); }
  .colonnes { columns: 2 520px; column-gap: var(--e-4); }
  .groupe { break-inside: avoid-column; background: var(--plaque); box-shadow: var(--ombre-plaque); border-radius: var(--r-grand); padding: var(--e-4) var(--e-5); margin-bottom: var(--e-4); }
  h2 { font-size: var(--t-fort); margin: 0 0 var(--e-2); }
  ul { list-style: none; margin: 0; padding: 0; }
  li { padding: var(--e-3) 0; border-top: 1px solid var(--c-trait); }
  li p { margin: 4px 0 0; line-height: 1.45; font-size: var(--t-petit); }
  .titre { display: flex; align-items: center; gap: var(--e-3); }
  .titre button { margin-left: auto; flex: none; }
  .titre strong { font-weight: 600; color: var(--c-texte-fort); }
  .parade { color: var(--c-accent-texte); }
  .masque strong, .masque p, .masque .parade { color: var(--c-texte-discret); }
  @media (max-width: 1100px) { .tete { grid-template-columns: 1fr; } }
</style>
