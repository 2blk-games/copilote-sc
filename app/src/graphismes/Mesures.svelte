<script lang="ts">
  // L'essai avant et après, puis ce que le PC a donné par version du jeu et par lieu.
  import { Alerte, Jauge, ListeDeroulante, Pastille } from '@copilote/ui';
  import { ATTENTE_S, changements, comparer, DUREE_S, nomNiveau, regrouper, type Essai } from '@copilote/graphismes';
  import { api } from '../lib/api';
  import { etat, horloge } from '../lib/etat.svelte';
  import { graphismes as g, paquet } from '../lib/graphismes.svelte';

  const essais = $derived(g.mesures?.essais ?? []);
  const groupes = $derived(regrouper(g.mesures?.minutes ?? []));
  const bilans = $derived(g.vue?.bilans ?? []);
  let nom = $state('');
  let reference = $state('');
  let effacer = $state(false);

  const dernier = $derived(essais[0]);
  const avant = $derived(essais.slice(1).find((e) => String(e.tsMs) === reference) ?? essais[1]);
  const resultat = $derived(dernier && avant ? comparer(avant.donnees, dernier.donnees) : null);
  const recu = $derived(etat.mode === 'demo' || (etat.connexions.telemetrie === 'connectee' && g.enPlace.GameTelemetryDebugInfo === 1));
  // Secondes depuis le lancement de l'essai, attente comprise.
  const ecoule = $derived(g.debutEssai === null ? 0 : Math.max(0, (horloge.maintenant - g.debutEssai) / 1000));
  const attente = $derived(g.debutEssai === null ? 0 : Math.max(0, Math.ceil((g.debutEssai - horloge.maintenant) / 1000)));

  const n = (x: number | null, d = 0) => (x === null ? '–' : x.toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d }));
  const quand = (t: number) => new Date(t).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  const titre = (e: { tsMs: number; donnees: Essai }) => `${e.donnees.nom || 'Essai'} · ${quand(e.tsMs)}`;
  const VERDICTS = { mieux: 'Mieux', moins: 'Moins bien', pareil: 'Pas de différence nette' };
  const differences = $derived(!dernier || !avant ? [] : Object.entries(changements(avant.donnees.reglages, dernier.donnees.reglages)).flatMap(([id, v]) => {
    const r = paquet.reglages.find((x) => x.id === id);
    return r ? [`${r.nom} : ${nomNiveau(paquet, r, avant.donnees.reglages[id])}, puis ${nomNiveau(paquet, r, v)}`] : [];
  }));

  async function toutEffacer() {
    effacer = false;
    try { await api.effacerMesuresGraphismes(); await g.relireMesures(); } catch (e) { g.erreur = String(e); }
  }
</script>

<div class="colonnes">
  <section class="c-plaque">
    <h2>Essai avant et après</h2>
    {#if g.debutEssai !== null}
      <div class="encours" role="status">
        <span class="c-n1">{attente || Math.max(0, Math.ceil(DUREE_S - ecoule))}<span class="c-unite">s</span></span>
        <p>{attente ? 'Retourne au jeu et ferme les menus.' : 'Mesure en cours. Joue normalement, sans changer de lieu.'}</p>
        <Jauge nom="Avancement de l'essai" part={attente ? 0 : ecoule / DUREE_S} />
        <button type="button" onclick={() => g.annulerEssai()}>Arrêter</button>
      </div>
    {:else}
      <ol>
        <li>Choisis un endroit calme et facile à retrouver, par exemple ton hangar.</li>
        <li>Lance un essai : {ATTENTE_S} secondes pour revenir au jeu, puis {DUREE_S / 60} minutes de mesure.</li>
        <li>Change un seul réglage, relance le jeu s'il le faut, reviens au même endroit et refais l'essai.</li>
      </ol>
      {#if !recu}<Alerte>{g.enPlace.GameTelemetryDebugInfo !== 1 ? 'Allume d\'abord « Mesures envoyées au Copilote » dans la vue Réglages.' : 'Le Copilote n\'est pas relié au jeu. Lance une partie pour mesurer.'}</Alerte>{/if}
      <div class="lancer">
        <input type="text" maxlength="60" placeholder="Ce que tu essaies, par exemple « VSync coupée »" aria-label="Nom de l'essai" bind:value={nom} />
        <button type="button" class="principal" disabled={!recu} onclick={() => { g.lancerEssai(nom); nom = ''; }}>Lancer un essai</button>
      </div>
    {/if}
    {#if g.erreurEssai}<Alerte ton="danger">{g.erreurEssai}</Alerte>{/if}
  </section>

  <section class="c-plaque">
    <h2>Résultat</h2>
    {#if resultat}
      <div class="verdict">
        <Pastille ton={resultat.verdict === 'mieux' ? 'ok' : resultat.verdict === 'moins' ? 'attention' : 'neutre'}>{VERDICTS[resultat.verdict]}</Pastille>
        <span class="c-n2">{resultat.gain > 0 ? '+' : resultat.gain < 0 ? '−' : ''}{n(Math.abs(resultat.gain), 1)}<span class="c-unite">% d'images par seconde</span></span>
      </div>
      <table class="c-tableau">
        <thead><tr><th></th><th class="nombre">Avant</th><th class="nombre">Après</th></tr></thead>
        <tbody>
          <tr><th scope="row">Images par seconde</th><td class="nombre">{n(avant.donnees.imagesS)}</td><td class="nombre">{n(dernier.donnees.imagesS)}</td></tr>
          <tr><th scope="row">Dans les moments lents</th><td class="nombre">{n(avant.donnees.imagesSBas)}</td><td class="nombre">{n(dernier.donnees.imagesSBas)}</td></tr>
          <tr><th scope="row">Processeur, par image</th><td class="nombre">{n(avant.donnees.principalMs, 1)} ms</td><td class="nombre">{n(dernier.donnees.principalMs, 1)} ms</td></tr>
          <tr><th scope="row">Carte graphique, par image</th><td class="nombre">{n(avant.donnees.carteMs, 1)} ms</td><td class="nombre">{n(dernier.donnees.carteMs, 1)} ms</td></tr>
        </tbody>
      </table>
      <p class="doux">{resultat.verdict === 'pareil' ? `Sous ${n(resultat.seuil, 1)} % d'écart, la différence se confond avec les variations normales du jeu. ` : ''}{differences.length ? `Réglages changés : ${differences.join(' ; ')}.` : 'Aucun réglage suivi par l\'app n\'a changé entre les deux.'}</p>
      {#each resultat.prudence as p (p)}<Alerte>{p}</Alerte>{/each}
      <div class="champ"><span>Dernier essai : {titre(dernier)}. Comparé à :</span>
        <div class="liste-choix"><ListeDeroulante nom="Essai de référence" choix={essais.slice(1).map((e) => ({ id: String(e.tsMs), nom: titre(e) }))} bind:value={() => String(avant.tsMs), (v) => (reference = v)} /></div></div>
    {:else if dernier}
      <p><span class="c-n2">{n(dernier.donnees.imagesS)}<span class="c-unite">images par seconde</span></span></p>
      <p class="doux">{titre(dernier)}, {dernier.donnees.lieu ?? 'lieu inconnu'}. C'est ton point de départ : change un réglage et refais l'essai.</p>
    {:else}<p class="doux">Le résultat s'affiche ici après deux essais.</p>{/if}
  </section>
</div>

<section class="c-plaque">
  <h2>En jouant, par version et par lieu</h2>
  {#if groupes.length}
    <table class="c-tableau">
      <thead><tr><th>Version du jeu</th><th>Lieu</th><th>Réglages</th><th class="nombre">Images/s</th><th class="nombre">Moments lents</th><th class="nombre">Processeur</th><th class="nombre">Carte</th><th class="nombre">Mémoire vidéo</th><th class="nombre">Temps de jeu</th></tr></thead>
      <tbody>
        {#each groupes.slice(0, 40) as x (`${x.version}|${x.profil}|${x.lieu}`)}
          <tr><td>{x.version ?? '–'}</td><td>{x.lieu ?? 'Inconnu'}</td><td>{x.profil === g.vue?.profil ? 'Actuels' : 'D\'avant'}</td><td class="nombre fort">{n(x.imagesS)}</td><td class="nombre">{n(x.imagesSBas)}</td><td class="nombre">{n(x.principalMs, 1)} ms</td><td class="nombre">{n(x.carteMs, 1)}{x.carteMs === null ? '' : ' ms'}</td><td class="nombre">{x.vramMo ? `${n(x.vramMo / 1024, 1)} Go` : '–'}</td><td class="nombre">{x.minutes} min</td></tr>
        {/each}
      </tbody>
    </table>
  {:else}<p class="doux">Joue avec le Copilote ouvert et l'option « Mesures envoyées au Copilote » allumée : chaque minute de jeu est comptée ici toute seule. Il en faut trois au même endroit.</p>{/if}
</section>

<section class="c-plaque">
  <h2>Bilans écrits par le jeu</h2>
  {#if bilans.length}
    <table class="c-tableau">
      <thead><tr><th>Partie finie le</th><th>Version du jeu</th><th class="nombre">Durée</th><th class="nombre">Images/s</th><th class="nombre">Processeur</th><th class="nombre">Carte</th></tr></thead>
      <tbody>
        {#each bilans as b (b.tsMs)}
          <tr><td>{quand(b.tsMs)}</td><td>{b.version ?? '–'}</td><td class="nombre">{n(b.dureeS / 60)} min</td><td class="nombre fort">{n(b.imagesS)}</td><td class="nombre">{n(b.principalMs, 1)} ms</td><td class="nombre">{b.carteMs === null ? '–' : `${n(b.carteMs, 1)} ms`}</td></tr>
        {/each}
      </tbody>
    </table>
    <p class="doux">Lus dans le journal du jeu et ses sauvegardes, moyenne de toute la partie. Un tiret : le jeu a écrit une valeur impossible.</p>
  {:else}<p class="doux">Le jeu écrit un bilan quand tu quittes l'univers. Aucun dans ses derniers journaux.</p>{/if}
</section>

{#if g.mesures?.minutes.length || essais.length}
  <div class="effacer">
    <span class="doux">Tes mesures restent sur ce PC.</span>
    {#if effacer}<span>Effacer tous les essais et toutes les mesures ? C'est définitif.</span><button type="button" onclick={() => (effacer = false)}>Garder</button><button type="button" class="danger" onclick={toutEffacer}>Effacer</button>
    {:else}<button type="button" class="lien" onclick={() => (effacer = true)}>Effacer mes mesures</button>{/if}
  </div>
{/if}

<style>
  h2 { font-size: var(--t-fort); margin: 0 0 var(--e-3); }
  .c-plaque { padding: var(--e-4) var(--e-5); min-width: 0; }
  .doux { color: var(--c-texte-doux); font-size: var(--t-petit); }
  .colonnes { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(480px, 100%), 1fr)); gap: var(--e-4); align-items: start; }
  ol { margin: 0 0 var(--e-4); padding-left: 1.3em; display: grid; gap: var(--e-2); }
  .lancer { display: flex; gap: var(--e-3); margin-top: var(--e-4); }
  .lancer input { flex: 1; min-width: 0; }
  .encours { display: grid; gap: var(--e-3); justify-items: start; }
  .encours p { margin: 0; }
  .encours :global(.c-barre) { width: 100%; }
  .verdict { display: flex; align-items: center; gap: var(--e-4); margin-bottom: var(--e-3); }
  .champ { display: flex; align-items: center; gap: var(--e-3); margin-top: var(--e-3); font-size: var(--t-petit); color: var(--c-texte-doux); flex-wrap: wrap; }
  .liste-choix { flex: 1 1 220px; }
  tbody th { font-weight: 400; }
  .fort { color: var(--c-texte-fort); font-weight: 600; }
  .effacer { display: flex; align-items: center; justify-content: flex-end; gap: var(--e-3); }
  .effacer .doux { margin-right: auto; }
</style>
