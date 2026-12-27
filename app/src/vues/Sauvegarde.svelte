<script lang="ts">
  // Paramètres › Sauvegarde (ADR 0043) : emporter ses réglages dans un fichier, ou reprendre ceux d'un autre.
  import { relaunch } from '@tauri-apps/plugin-process';
  import ImportReglages from '../composants/ImportReglages.svelte';
  import { exporterReglages, reglagesDAvant, revenirAvant } from '../lib/partage.svelte';
  import { GROUPES, type Destinataire } from '../lib/partage-reglages';

  let pour = $state<Destinataire>('moi');
  let importe = $state(false);
  let encours = $state(false);
  let mot = $state<{ ton: 'ok' | 'danger'; texte: string } | null>(null);
  const avant = reglagesDAvant();
  let erreurRetour = $state('');

  const CHOIX: { id: Destinataire; nom: string; aide: string }[] = [
    { id: 'moi', nom: 'Pour moi, sur un autre PC', aide: 'Tout, y compris tes sticks, ta flotte et tes plans.' },
    { id: 'autre', nom: 'Pour quelqu\'un d\'autre', aide: 'Sans ce qui t\'est propre : ni matériel, ni flotte, ni phrases écrites par toi.' },
  ];
  const dedans = $derived(GROUPES.filter((g) => pour === 'moi' || !g.perso));

  async function exporter() {
    encours = true;
    mot = null;
    try {
      if (await exporterReglages(pour)) mot = { ton: 'ok', texte: 'Fichier enregistré.' };
    } catch (e) {
      mot = { ton: 'danger', texte: `Fichier non enregistré : ${e}` };
    } finally { encours = false; }
  }
  async function revenir() {
    if (!avant) return;
    encours = true;
    try {
      await revenirAvant(avant);
      await relaunch();
    } catch (e) {
      erreurRetour = `Retour impossible : ${e}`;
      encours = false;
    }
  }
  const quand = (t: number) => new Date(t).toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
</script>

<div class="colonnes">
  <section>
    <h2>Exporter mes réglages</h2>
    <fieldset>
      <legend class="doux">Le fichier est</legend>
      {#each CHOIX as c (c.id)}
        <label class="case"><input type="radio" name="pour" value={c.id} bind:group={pour} /><span><b>{c.nom}</b><small>{c.aide}</small></span></label>
      {/each}
    </fieldset>
    <h3>Dans le fichier</h3>
    <ul>{#each dedans as g (g.id)}<li><b>{g.nom}</b> <span class="doux">{g.aide}</span></li>{/each}</ul>
    <p class="doux">Jamais dedans : la clé de l'assistant IA, le mot de passe de la télémétrie, les téléphones reliés, les dossiers de ton PC, ton journal et tes ventes.</p>
    <button type="button" class={{ principal: !importe }} disabled={encours} onclick={exporter}>Enregistrer le fichier</button>
    {#if mot}<p class="mot c-ton-{mot.ton}" role={mot.ton === 'danger' ? 'alert' : 'status'}>{mot.texte}</p>{/if}
  </section>
  <div>
    <section>
      <h2>Importer des réglages</h2>
      {#if !importe}<p class="doux">Tu vois chaque changement avant d'accepter, et tu choisis ce que tu prends. Rien n'est écrit dans le jeu.</p>{/if}
      <ImportReglages bind:ouvert={importe} />
    </section>
    {#if avant && !importe}
      <section>
        <h2>Revenir en arrière</h2>
        <p class="doux">Des réglages ont été importés le {quand(avant.le)}. Ceux d'avant sont gardés sur ce PC.</p>
        <button type="button" disabled={encours} onclick={revenir}>Remettre mes réglages d'avant et relancer</button>
        {#if erreurRetour}<p class="mot c-ton-danger" role="alert">{erreurRetour}</p>{/if}
      </section>
    {/if}
  </div>
</div>

<style>
  .colonnes { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(480px, 100%), 1fr)); gap: 0 var(--e-4); align-items: start; }
  .colonnes > * { min-width: 0; }
  section { background: var(--plaque); box-shadow: var(--ombre-plaque); border-radius: var(--r-grand); padding: var(--e-4) var(--e-5) var(--e-5); margin-bottom: var(--e-4); }
  h2 { font-size: var(--t-fort); margin: 0 0 var(--e-2); }
  h3 { font-size: var(--t-corps); font-weight: 600; margin: var(--e-4) 0 var(--e-2); }
  fieldset { border: 0; margin: 0; padding: 0; }
  legend { padding: 0; }
  .doux { color: var(--c-texte-doux); }
  p { margin: 0 0 var(--e-4); }
  .case { display: flex; align-items: center; gap: var(--e-3); min-height: var(--cible, 44px); padding: 6px 0; cursor: pointer; }
  .case input { flex: none; }
  .case span { display: flex; flex-direction: column; gap: 2px; }
  .case small { color: var(--c-texte-doux); font-size: var(--t-legende); line-height: 1.4; }
  b { font-weight: 600; color: var(--c-texte-fort); }
  ul { list-style: none; margin: 0 0 var(--e-4); padding: 0; }
  li { display: grid; grid-template-columns: 11em minmax(0, 1fr); gap: var(--e-3); padding: 5px 0; }
  .mot { margin: var(--e-3) 0 0; }
</style>
