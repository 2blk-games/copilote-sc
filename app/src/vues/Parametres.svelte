<script lang="ts">
  // Paramètres, et assistant du premier lancement (même écran, guidé).
  import { onMount } from 'svelte';
  import Versions from './Versions.svelte';
  import { open } from '@tauri-apps/plugin-dialog';
  import { Alerte, Pastille } from '@copilote/ui';
  import { api, type Config, type InfoDossierJeu } from '../lib/api';
  import { etat } from '../lib/etat.svelte';
  import { reglages, enregistrer as enregistrerReglages } from '../lib/reglages.svelte';
  import { ETATS_LIENS } from '../lib/liens';
  import { modifierConfig } from '../lib/config';
  import { ANCRES_HUD, appliquerHud } from '../lib/hud-fenetre';
  import ReglagesIa from '../composants/ReglagesIa.svelte';
  import { Onglets } from '@copilote/ui';
  import RaccourcisJeu from '../composants/RaccourcisJeu.svelte';
  import CouleurApp from '../composants/CouleurApp.svelte';
  import PersonnageHologramme from '../composants/PersonnageHologramme.svelte';
  import BoutonsSticks from '../composants/BoutonsSticks.svelte';
  import { disponible, nav } from '../lib/navigation.svelte';
  import Traduction from './Traduction.svelte';
  import SuiviVisage from './SuiviVisage.svelte';
  import Telephone from './Telephone.svelte';
  import Controle from './Controle.svelte';
  import Voix from './Voix.svelte';
  import BugsDuJeu from './BugsDuJeu.svelte';
  import Sauvegarde from './Sauvegarde.svelte';
  import Souci from './Souci.svelte';
  import Fonctions from './Fonctions.svelte';

  let { assistant = false, ontermine }: { assistant?: boolean; ontermine: () => void } = $props();
  const VUES = [{ id: 'reglages', nom: 'Réglages' }, { id: 'fonctions', nom: 'Fonctions' }, { id: 'voix', nom: 'Voix' }, { id: 'visage', nom: 'Webcam et tête' }, { id: 'telephone', nom: 'Téléphone' }, { id: 'traduction', nom: 'Traduction du jeu' }, { id: 'controle', nom: 'Après une mise à jour' }, { id: 'bugs', nom: 'Bugs du jeu' }, { id: 'versions', nom: 'Versions' }, { id: 'sauvegarde', nom: 'Sauvegarde' }, { id: 'souci', nom: 'Un souci' }];
  const vues = $derived(VUES.filter((v) => disponible(v.id)));
  const vue = $derived(assistant ? 'reglages' : (vues.find((v) => v.id === nav.vues.parametres)?.id ?? 'reglages'));

  let config: Config = $state({ dossierJeu: null, dossierDonnees: null, telemetrie: true, assistantFait: false, demo: false, masquerCaptures: false });
  let dossierDonneesDefaut = $state('');
  let detectes: string[] = $state([]);
  let info: InfoDossierJeu | null = $state(null);
  let motDePasse = $state('');
  let message = $state('');

  onMount(async () => {
    const v = await api.lireConfig();
    config = v.config;
    dossierDonneesDefaut = v.dossierDonnees;
    if (!config.dossierJeu) {
      detectes = await api.detecterJeu();
      // Pendant l'assistant, rien n'est retenu avant « C'est parti ».
      if (detectes.length) { config.dossierJeu = detectes[0]; if (!assistant) await garder({ dossierJeu: detectes[0] }); }
    }
    await inspecter();
  });

  /** Retient un réglage dès qu'il change. */
  async function garder(partiel: Partial<Config>) {
    if (assistant) return;
    try {
      await modifierConfig(partiel);
      message = '';
    } catch (e) {
      message = `Réglage non enregistré : ${e}`;
    }
  }
  async function garderDossierJeu() {
    config.dossierJeu = config.dossierJeu?.trim() || null;
    await inspecter();
    if (config.dossierJeu && !info?.valide) message = 'Ce dossier n\'est pas celui du jeu : le Copilote garde le précédent.';
    else await garder({ dossierJeu: config.dossierJeu });
  }
  async function garderDonnees() {
    config.dossierDonnees = config.dossierDonnees?.trim() || null;
    await garder({ dossierDonnees: config.dossierDonnees });
  }

  async function inspecter() {
    info = config.dossierJeu ? await api.inspecterDossierJeu(config.dossierJeu) : null;
  }

  async function choisir(cible: 'dossierJeu' | 'dossierDonnees') {
    const d = await open({ directory: true, multiple: false, defaultPath: config[cible] ?? undefined });
    if (typeof d === 'string') {
      config[cible] = d;
      await (cible === 'dossierJeu' ? garderDossierJeu() : garderDonnees());
    }
  }

  async function activerUserCfg() {
    if (!config.dossierJeu) return;
    try {
      await api.activerTelemetrieUserCfg(config.dossierJeu);
      message = 'Ligne ajoutée à user.cfg (copie de l\'ancien fichier gardée à côté). Relance le jeu pour qu\'elle compte.';
      await inspecter();
    } catch (e) {
      message = String(e);
    }
  }

  async function enregistrerMotDePasse() {
    try {
      await api.enregistrerMotDePasse(motDePasse);
      message = motDePasse ? 'Mot de passe gardé dans le coffre de Windows.' : 'Mot de passe effacé.';
      motDePasse = '';
    } catch (e) {
      message = String(e);
    }
  }

  async function terminer() {
    try {
      const { dossierJeu, dossierDonnees, telemetrie } = config;
      await modifierConfig({ dossierJeu, dossierDonnees: dossierDonnees?.trim() || null, telemetrie, assistantFait: true });
      ontermine();
    } catch (e) {
      message = String(e);
    }
  }

  let erreurHud = $state('');
  async function reglerHud() {
    enregistrerReglages();
    try {
      await appliquerHud();
      erreurHud = '';
    } catch (e) {
      // La case ne reste pas cochée pour un HUD qui n'est pas là.
      reglages.hud.actif = false;
      enregistrerReglages();
      erreurHud = `Le HUD n'a pas pu s'ouvrir : ${e}`;
    }
  }
</script>

<header>
  <h1>{assistant ? 'Bienvenue dans Copilote SC' : 'Paramètres'}</h1>
  {#if !assistant}
    <Onglets nom="Vues" choix={vues} actif={vue} onchoisir={(id: string) => (nav.vues.parametres = id)} />
  {/if}
</header>
{#if vue === 'traduction'}
  <Traduction />
{:else if vue === 'visage'}
  <SuiviVisage />
{:else if vue === 'telephone'}
  <Telephone />
{:else if vue === 'voix'}
  <Voix />
{:else if vue === 'fonctions'}
  <Fonctions />
{:else if vue === 'controle'}
  <Controle />
{:else if vue === 'bugs'}
  <BugsDuJeu />
{:else if vue === 'versions'}
  <Versions />
{:else if vue === 'sauvegarde'}
  <Sauvegarde />
{:else if vue === 'souci'}
  <Souci />
{:else}
{#if assistant}
  <p class="intro">Trois réglages, tous facultatifs, et c'est prêt. Rien ne quitte ton PC : l'app lit les fichiers du jeu et la télémétrie locale, et garde tout dans une base sur ton disque.</p>
{/if}

{#if message}<div class="message"><Alerte>{message}</Alerte></div>{/if}

<div class="colonnes">
<div>
<section>
  <h2>1. Dossier du jeu</h2>
  <p class="doux">Le dossier du canal, celui qui contient Game.log (par exemple …\StarCitizen\LIVE).</p>
  <div class="ligne">
    <input type="text" bind:value={config.dossierJeu} onchange={garderDossierJeu} placeholder="C:\Program Files\Roberts Space Industries\StarCitizen\LIVE" aria-label="Dossier du jeu" />
    <button type="button" onclick={() => choisir('dossierJeu')}>Parcourir…</button>
  </div>
  {#if detectes.length > 1}
    <p class="doux">Trouvés : {#each detectes as d (d)}<button type="button" class="lien" onclick={() => { config.dossierJeu = d; void garderDossierJeu(); }}>{d}</button> {/each}</p>
  {/if}
  {#if info}
    <div class="pastilles">
      <Pastille ton={info.gameLog ? 'ok' : 'danger'}>{info.gameLog ? 'Game.log trouvé' : 'Pas de Game.log'}</Pastille>
      {#if info.version}<Pastille ton="info">Jeu {info.version}</Pastille>{/if}
      <Pastille ton="neutre">{info.sauvegardes} anciens journaux</Pastille>
    </div>
  {/if}
</section>

<section>
  <h2>2. Télémétrie officielle</h2>
  <p class="doux">Depuis la 5.0, le jeu peut envoyer en local ton solde, ton lieu exact, ta mission suivie et le quantum. Elle est coupée par défaut dans le jeu : Options › Comms, FOIP, VR &amp; Head Tracking › Game Telemetry.</p>
  <label class="case"><input type="checkbox" bind:checked={config.telemetrie} onchange={() => garder({ telemetrie: config.telemetrie })} /> Se connecter à la télémétrie</label>
  {#if info && config.telemetrie}
    <div class="pastilles">
      <Pastille ton={info.telemetrieUserCfg ? 'ok' : 'neutre'}>{info.telemetrieUserCfg ? 'Activée dans user.cfg' : 'Pas dans user.cfg'}</Pastille>
      <Pastille ton={info.motDePasseTrouve ? 'ok' : 'neutre'}>{info.motDePasseTrouve ? 'Mot de passe lu dans le profil du jeu' : 'Mot de passe pas encore créé par le jeu'}</Pastille>
      <Pastille ton={etat.connexions.telemetrie === 'connectee' ? 'ok' : 'neutre'}>Connexion : {ETATS_LIENS.telemetrie[etat.connexions.telemetrie]}</Pastille>
    </div>
    {#if !info.telemetrieUserCfg}
      <p><button type="button" onclick={activerUserCfg}>L'activer pour moi dans user.cfg</button> <span class="doux">(ou coche l'option dans le menu du jeu)</span></p>
    {/if}
    <details>
      <summary>Mot de passe saisi à la main (seulement si la lecture automatique ne marche pas)</summary>
      <div class="ligne">
        <input type="password" bind:value={motDePasse} placeholder="Copié depuis les options du jeu" aria-label="Mot de passe de télémétrie" />
        <button type="button" onclick={enregistrerMotDePasse}>Garder</button>
      </div>
    </details>
  {/if}
</section>

<section>
  <h2>3. Données de l'app</h2>
  <p class="doux">Le journal (SQLite) et les exports. Par défaut : {dossierDonneesDefaut}</p>
  <div class="ligne">
    <input type="text" bind:value={config.dossierDonnees} onchange={garderDonnees} placeholder={dossierDonneesDefaut} aria-label="Dossier des données" />
    <button type="button" onclick={() => choisir('dossierDonnees')}>Parcourir…</button>
  </div>
</section>

{#if !assistant}<ReglagesIa />{/if}
{#if assistant}<p><button type="button" class="principal" onclick={terminer}>C'est parti</button></p>{/if}
</div>
<div>
{#if !assistant}
<section>
  <h2>Affichage</h2>
  <label class="case"><input type="checkbox" bind:checked={config.demo} onchange={() => garder({ demo: config.demo })} /> Mode démo : une partie simulée de 2 minutes et demie en boucle (rien n'est écrit dans le journal)</label>
  <label class="case"><input type="checkbox" bind:checked={config.masquerCaptures} onchange={() => garder({ masquerCaptures: config.masquerCaptures })} /> Cacher les fenêtres de l'app des captures d'écran et du streaming</label>
  <p class="doux">Le masquage des captures s'applique aux fenêtres ouvertes ensuite.</p>
</section>
<CouleurApp />
<PersonnageHologramme coupe={config.modelesSurDemande} />
<section>
  <h2>HUD sur le jeu</h2>
  <p class="doux">Un petit cadre posé par-dessus le jeu, dans un coin de ton écran principal : temps de saut quantique, objectif de la mission, zone, alertes, hauteur en te posant, oublis avant de décoller, minuteur et prochain arrêt de ta tournée. Il laisse passer la souris, ne prend jamais le clavier, et disparaît au menu.</p>
  <label class="case"><input type="checkbox" bind:checked={reglages.hud.actif} onchange={reglerHud} /> Afficher le HUD sur le jeu</label>
  {#if reglages.hud.actif}
    <div class="voix">
      <label class="case">Où
        <select bind:value={reglages.hud.ancre} onchange={reglerHud}>{#each ANCRES_HUD as a (a.id)}<option value={a.id}>{a.nom}</option>{/each}</select>
      </label>
      <label class="case"><span class="nom">Écart au bord</span> <input type="range" min="0" max="400" step="8" bind:value={reglages.hud.marge} style:--p={reglages.hud.marge / 4} onchange={reglerHud} /> <span class="doux nom">{reglages.hud.marge} px</span></label>
      <label class="case">Forme
        <select bind:value={reglages.hud.forme} onchange={reglerHud}><option value="complet">Un cadre de quelques lignes</option><option value="bande">Une seule ligne</option></select>
      </label>
    </div>
    <label class="case"><input type="checkbox" checked={reglages.hud.approche !== false} onchange={(ev) => { reglages.hud.approche = ev.currentTarget.checked; enregistrerReglages(); }} /> En te posant : la hauteur, la descente, le train et la douceur du posé</label>
    <label class="case"><input type="checkbox" checked={reglages.hud.depart !== false} onchange={(ev) => { reglages.hud.depart = ev.currentTarget.checked; enregistrerReglages(); }} /> Avant de décoller : ce que tu as oublié (la liste se règle dans Session › Avant de partir)</label>
  {/if}
  {#if erreurHud}<p class="c-ton-danger" role="alert">{erreurHud}</p>{/if}
  <p class="doux">Rien n'est injecté dans le jeu : c'est une fenêtre de Windows comme une autre. Si tu ne la vois pas en « Plein écran », passe le jeu en « Fenêtré sans bordure » dans ses options graphiques.</p>
</section>
<RaccourcisJeu />
<BoutonsSticks />
{/if}


<section class="confidentialite">
  <h2>Ce que l'app fait de tes données</h2>
  <ul>
    <li>Elle lit Game.log, les anciens journaux, user.cfg et le mot de passe de télémétrie du profil du jeu. Elle n'écrit dans le dossier du jeu que si tu cliques : « L'activer pour moi » ci-dessus, « L'activer dans user.cfg » dans l'écran Lancement, les boutons de l'écran Traduction, un nouveau profil de commandes, ou « Enregistrer dans le jeu » des écrans Webcam et tête et Graphismes (avec retour en arrière).</li>
    <li>Quand l'option « Game Telemetry Debug Info » du jeu est allumée, elle garde une moyenne de tes performances par minute (images par seconde, temps de calcul, mémoire vidéo, lieu). Tu peux tout effacer dans Graphismes › Mesures. ReShade n'est ni fourni ni installé par l'app.</li>
    <li>Après une mise à jour du jeu, elle lit quatre fichiers du jeu pour voir s'ils ont changé, puis efface sa copie. Elle ne modifie rien.</li>
    <li>L'image de ta webcam s'affiche seulement dans l'écran Webcam et tête, quand tu l'allumes. Elle n'est ni enregistrée ni envoyée.</li>
    <li>Le micro ne s'ouvre que si tu as allumé les commandes vocales, et seulement pendant que tu tiens ton bouton ou ta touche. Ta voix est comprise sur ton PC, sans Internet, et n'est jamais enregistrée. Seuls le texte entendu et ce qu'il a lancé vont dans le journal.</li>
    <li>Tout est gardé sur ton PC, dans le dossier de données ci-dessus. La télémétrie ne part jamais sur Internet. Si tu relies un téléphone (vue Téléphone, éteinte par défaut), il la reçoit chiffrée, par ton réseau local.</li>
    <li>Ce qui contacte Internet : les prix publics de UEX (Trading, Encyclopédie et recherche), Star Citizen Wiki (Trading), le téléchargement d'une traduction ou d'une voix quand tu cliques, et la recherche d'une nouvelle version sur GitHub à l'ouverture, qui se coupe dans Fonctions.</li>
    <li>L'assistant IA n'envoie rien tant que tu n'as pas mis ta clé et cliqué sur « Demander à l'IA ». Il envoie alors à Anthropic ta question, les fiches de données du jeu qu'il consulte pour y répondre et, si tu actives la recherche web, ce qu'il lit sur les sites autorisés. Jamais ta position, ton vaisseau, ton solde, ton pseudo, tes touches ni tes rangs.</li>
    <li>App non officielle, sans lien avec Cloud Imperium Games. Elle n'envoie une action au jeu que quand tu appuies sur un de ses boutons, sur le PC ou sur un téléphone relié, ou quand tu la demandes à voix haute, bouton tenu. Jamais toute seule, et une seule action par phrase.</li>
  </ul>
</section>
</div>
</div>
{/if}

<style>
  h2 { font-size: var(--t-fort); margin: 0 0 var(--e-2); }
  header { display: flex; align-items: center; gap: var(--e-5); margin-bottom: var(--e-4); }
  h1 { margin: 0; }
  /* Deux colonnes dès qu'il y a la place : les réglages à gauche, le reste à droite. */
  .colonnes { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(520px, 100%), 1fr)); gap: 0 var(--e-4); align-items: start; }
  .colonnes > div { min-width: 0; }
  section { background: var(--plaque); box-shadow: var(--ombre-plaque); border-radius: var(--r-grand); padding: var(--e-4) var(--e-5); margin-bottom: var(--e-4); }
  .intro, .doux { color: var(--c-texte-doux); }
  .ligne { display: flex; gap: var(--e-3); margin: var(--e-2) 0; }
  input[type='text'], input[type='password'] { flex: 1; }
  .pastilles { display: flex; flex-wrap: wrap; gap: var(--e-2); margin-top: var(--e-2); }
  .case { display: flex; align-items: center; gap: var(--e-3); min-height: var(--cible, 44px); cursor: pointer; }
  .message { margin-bottom: var(--e-4); }
  .confidentialite li + li { margin-top: 6px; }
  .confidentialite ul { margin: 0; padding-left: 1.2em; color: var(--c-texte-doux); }
  details { margin-top: var(--e-3); }
  .nom { white-space: nowrap; }
  .voix { padding-left: var(--e-5); }
</style>
