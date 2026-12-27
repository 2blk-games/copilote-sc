<script lang="ts">
  // Paramètres › Fonctions (ADR 0036) : tout ce qui s'allume ou se coupe dans le Copilote, au même endroit.
  // Chaque case agit et se retient tout de suite.
  import { onMount } from 'svelte';
  import { lancement } from '../lancement/etat.svelte';
  import { api, type Config } from '../lib/api';
  import { enregistrerBugs, reglagesBugs } from '../lib/bugs.svelte';
  import { modifierConfig } from '../lib/config';
  import { RETIRABLES } from '../lib/modules';
  import { aller, disponible } from '../lib/navigation.svelte';
  import { OUTILS, utilise } from '../lib/outils';
  import { appliquerRaccourcis } from '../lib/raccourcis.svelte';
  import { enregistrer, reglages } from '../lib/reglages.svelte';
  import { annoncesActives, commandesActives } from '../lib/voix-reglages.svelte';

  let config = $state<Config | null>(null);
  let dossier = $state('');
  let erreur = $state('');
  onMount(async () => {
    const v = await api.lireConfig();
    config = v.config;
    dossier = v.fichierConfig.replace(/[\\/][^\\/]+$/, '');
  });
  async function regler(partiel: Partial<Config>) {
    try { config = await modifierConfig(partiel); erreur = ''; } catch (e) { erreur = `Réglage non enregistré : ${e}`; }
  }
  const aide = (o: (typeof OUTILS)[number]) =>
    !utilise(reglages.outils, o.id) ? o.sans
    : o.id === 'voix' && !annoncesActives() && !commandesActives() ? 'Muette pour l\'instant : allume les annonces ou les commandes vocales dans l\'onglet Voix.'
    : o.montre;
  function menu(id: string, oui: boolean) {
    reglages.horsMenu = [...reglages.horsMenu.filter((x) => x !== id), ...(oui ? [] : [id])];
    enregistrer();
  }
  const ecrans = $derived(RETIRABLES.filter((m) => disponible(m.id)));

  /** Ce que l'app sait écrire dans le jeu, et le bouton qui le fait. */
  const ECRITURES = [
    { nom: 'Télémétrie', quoi: 'une ligne dans user.cfg', vue: ['parametres', 'reglages'] },
    { nom: 'Graphismes', quoi: 'les réglages que tu choisis', vue: ['graphismes', 'reglages'] },
    { nom: 'Webcam et tête', quoi: 'FOIP et suivi de la tête', vue: ['parametres', 'visage'] },
    { nom: 'Traduction du jeu', quoi: 'les textes français', vue: ['parametres', 'traduction'] },
    { nom: 'Commandes', quoi: 'un profil neuf, à charger toi-même', vue: ['commandes'] },
  ];
  const ecritures = $derived(ECRITURES.filter((e) => disponible(e.vue[1] ?? '') && disponible(e.vue[0])));
</script>

{#snippet ligne(nom: string, aide: string, coche: boolean, changer: (oui: boolean) => void)}
  <label class="case">
    <input type="checkbox" checked={coche} onchange={(e) => changer(e.currentTarget.checked)} />
    <span><b>{nom}</b><small>{aide}</small></span>
  </label>
{/snippet}

<p class="intro">Rien n'est obligatoire. Chaque case agit tout de suite et reste comme tu l'as laissée, même après une mise à jour.</p>
{#if erreur}<p class="c-ton-danger" role="alert">{erreur}</p>{/if}

<div class="colonnes">
  <div>
    <section>
      <h2>Ce que tu utilises</h2>
      {#each OUTILS as o (o.id)}
        {@render ligne(o.nom, aide(o), utilise(reglages.outils, o.id), (oui) => { reglages.outils[o.id] = oui; enregistrer(); })}
      {/each}
      <p class="doux">Une case décochée retire ses écrans et ses étapes de lancement. Tes réglages sont gardés si tu reviens dessus. HidHide et Joystick Gremlin restent comme ils sont.</p>
    </section>
    <section>
      <h2>Écrans du menu</h2>
      <div class="grille">
        {#each ecrans as m (m.id)}
          <label class="case"><input type="checkbox" checked={!reglages.horsMenu.includes(m.id)} onchange={(e) => menu(m.id, e.currentTarget.checked)} /> {m.nom}</label>
        {/each}
      </div>
      <p class="doux">Un écran retiré du menu s'ouvre encore par la recherche (Ctrl + K).</p>
    </section>
  </div>
  <div>
    <section>
      <h2>Ce que le Copilote fait tout seul</h2>
      {@render ligne('Suivre ce que tu fais', 'Le tableau de bord change d\'écran quand tu passes à pied, aux commandes ou en minage.', reglages.ongletAuto, (oui) => { reglages.ongletAuto = oui; enregistrer(); })}
      {@render ligne('Raccourcis clavier pendant le jeu', 'Les touches se changent une par une dans Réglages.', reglages.auto.raccourcis, (oui) => { reglages.auto.raccourcis = oui; enregistrer(); void appliquerRaccourcis(); })}
      {#if utilise(reglages.outils, 'sticks')}
        {@render ligne('Pages sur les boutons des sticks', 'Le Copilote lit les boutons que ton jeu n\'utilise pas.', reglages.boutons.actif, (oui) => { reglages.boutons.actif = oui; enregistrer(); })}
        {@render ligne('Suivre les versions de Joystick Gremlin et de HidHide', 'Une fois par jour, sur GitHub, quand tu ouvres Lancement. Un avis et un lien, rien ne s\'installe.', reglages.auto.outils, (oui) => { reglages.auto.outils = oui; enregistrer(); })}
      {/if}
      {#if config}
        {@render ligne('Fabriquer les modèles 3D', 'Une fois par vaisseau ou par tenue, en fond, à partir de ton jeu. Demande StarBreaker.', !config.modelesSurDemande, (oui) => regler({ modelesSurDemande: !oui }))}
        {@render ligne('Garder la dernière minute avant une perte', 'Vaisseau perdu ou mort : tu la revois dans Session › Pertes. Elle reste sur ton PC, les 30 dernières.', !config.sansBoiteNoire, (oui) => regler({ sansBoiteNoire: !oui }))}
      {/if}
      {#if config}
        {@render ligne('Estimer le temps qu\'il reste', 'Oxygène, faim et soif, sur les écrans, le HUD, le téléphone et à la voix.', !config.sansAutonomie, (oui) => regler({ sansAutonomie: !oui }))}
      {/if}
      {@render ligne('Tout préparer à l\'ouverture', 'Déroule l\'écran Lancement dès que tu ouvres le Copilote.', lancement.reglages.auto, (oui) => { lancement.reglages.auto = oui; lancement.garderReglages(); })}
      {@render ligne('Prévenir des bugs connus du jeu', 'Quand ton vaisseau, ton lieu, ta mission ou ton trajet est touché. Le détail est dans l\'onglet Bugs du jeu.', reglagesBugs.actif && reglagesBugs.prevenir, (oui) => { reglagesBugs.prevenir = oui; if (oui) reglagesBugs.actif = true; enregistrerBugs(); })}
      {@render ligne('Relire la liste de ces bugs', 'Une fois par jour, sur GitHub. Rien n\'est envoyé.', reglagesBugs.enLigne, (oui) => { reglagesBugs.enLigne = oui; enregistrerBugs(); })}
      {@render ligne('Se contrôler après une mise à jour du jeu', 'Te prévient si quelque chose ne répond plus.', reglages.auto.controle, (oui) => { reglages.auto.controle = oui; enregistrer(); })}
      {@render ligne('Chercher une nouvelle version du Copilote', 'À l\'ouverture, sur GitHub. Rien ne s\'installe sans ton clic.', reglages.auto.maj, (oui) => { reglages.auto.maj = oui; enregistrer(); })}
    </section>
    <section>
      <h2>Ce qui touche aux fichiers du jeu</h2>
      <p class="doux">Seulement sur ton clic, dans ces écrans. Jamais au lancement, et jamais refait derrière toi si tu changes un réglage dans le jeu.</p>
      <ul>
        {#each ecritures as e (e.nom)}
          <li><button type="button" class="lien" onclick={() => aller(e.vue[0], e.vue[1])}>{e.nom}</button> <span class="doux">{e.quoi}</span></li>
        {/each}
      </ul>
    </section>
    {#if dossier}<p class="doux memoire">Tes choix sont gardés sur ton PC, dans {dossier}.</p>{/if}
  </div>
</div>

<style>
  h2 { font-size: var(--t-fort); margin: 0 0 var(--e-2); }
  .intro, .doux { color: var(--c-texte-doux); }
  .intro { margin: 0 0 var(--e-4); }
  .colonnes { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(520px, 100%), 1fr)); gap: 0 var(--e-4); align-items: start; }
  .colonnes > div { min-width: 0; }
  section { background: var(--plaque); box-shadow: var(--ombre-plaque); border-radius: var(--r-grand); padding: var(--e-4) var(--e-5); margin-bottom: var(--e-4); }
  .case { display: flex; align-items: center; gap: var(--e-3); min-height: var(--cible, 44px); padding: 6px 0; cursor: pointer; }
  .case input { flex: none; }
  .case span { display: flex; flex-direction: column; gap: 2px; }
  .case b { font-weight: 600; color: var(--c-texte-fort); }
  .case small { color: var(--c-texte-doux); font-size: var(--t-legende); line-height: 1.4; }
  .grille { display: grid; grid-template-columns: repeat(auto-fill, minmax(170px, 1fr)); gap: 0 var(--e-4); }
  .grille .case { padding: 0; }
  ul { list-style: none; margin: 0; padding: 0; }
  li { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px var(--e-3); padding: 5px 0; }
  .memoire { margin: 0 var(--e-2); font-size: var(--t-legende); overflow-wrap: anywhere; }
</style>
