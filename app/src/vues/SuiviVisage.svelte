<script lang="ts">
  // FOIP et suivi de la tête : voir ce qui bloque, régler, enregistrer dans les réglages du jeu.
  // Rien n'est écrit sans clic sur « Enregistrer », et seulement jeu fermé (ADR 0016).
  import { onMount } from 'svelte';
  import { Alerte, Curseur, ListeDeroulante, Pastille } from '@copilote/ui';
  import { allumes, changements, diagnostiquer, type Reglage, type Valeurs } from '@copilote/suivi-visage';
  import { api, type VueVisage } from '../lib/api';
  import { commande, envoyer, proposee, suivreActions } from '../lib/commande.svelte';
  import { ecran } from '../commandes/etat.svelte';
  import { nomSource } from '@copilote/commandes';
  import { aller } from '../lib/navigation.svelte';
  import { utilise } from '../lib/outils';
  import { reglages } from '../lib/reglages.svelte';
  import { CARTE_SUIVI, completerVisage, interrupteurs, paquetVisage as paquet, touchesSuivi, type Interrupteur } from '../lib/visage';
  import EssaiWebcam from '../composants/EssaiWebcam.svelte';
  import Verrou from '../composants/Verrou.svelte';

  let vue = $state<VueVisage | null>(null);
  let valeurs = $state<Valeurs>({});
  let message = $state('');
  let erreur = $state('');
  let occupe = $state(false);

  const enPlace = $derived(completerVisage(vue?.valeurs ?? {}));
  const modifs = $derived(changements(enPlace, valeurs));
  const nModifs = $derived(Object.keys(modifs).length);
  const constats = $derived(vue ? diagnostiquer(paquet, valeurs, vue.cameraChoisie, vue.camera) : []);
  const bloquants = $derived(constats.filter((c) => c.ton !== 'info').length);
  const corrigeable = $derived(constats.some((c) => c.correction));
  const actifs = $derived(allumes(enPlace));
  // Ces deux-là ont leur interrupteur en haut de l'écran, écrit tout de suite.
  const INTERRUPTEURS = ['EnableFacewareSystemLive', 'HeadtrackingToggle'];
  const parGroupe = (g: Reglage['groupe']) => paquet.reglages.filter((r) => r.groupe === g && !INTERRUPTEURS.includes(r.id));
  const AIDES: Record<Interrupteur['id'], { nom: string; aide: string }> = {
    foip: { nom: 'FOIP', aide: 'Ton visage anime ton personnage. La couper arrête aussi le suivi par webcam.' },
    suivi: { nom: 'Suivi de la tête', aide: 'La vue tourne avec ta tête. Si ça te donne la nausée, coupe-le et garde la FOIP.' },
  };

  // Les touches du joueur : sa place sur les sticks quand le profil Gremlin est connu, sinon le nom lu dans le jeu.
  const touches = $derived(touchesSuivi(ecran.brut?.profil.liaisons ?? []));
  const sticks = $derived(utilise(reglages.outils, 'sticks') && !!ecran.actuel);
  function surStick(action: string): string | null {
    const s = ecran.ou(CARTE_SUIVI, action);
    if (!s) return null;
    const couche = s.mode === ecran.montage.modes[0]?.id ? null : ecran.montage.modes.find((m) => m.id === s.mode)?.nom;
    return `${nomSource(s)}${couche ? ` · couche ${couche}` : ''}`;
  }
  /** L'écran Commandes s'ouvre, boutons libres montrés : le prochain cliqué reçoit l'action. */
  function choisirBouton(t: { id: string; nom: string }) {
    ecran.selection = null;
    ecran.contexte = 'tous';
    ecran.libres = true;
    ecran.pose = { carte: CARTE_SUIVI, action: t.id, nom: t.nom };
    aller('commandes');
  }
  const nombre = (x: number) => x.toLocaleString('fr-FR', { maximumFractionDigits: 2 });

  function recevoir(v: VueVisage, garder: Valeurs = {}) {
    vue = v;
    valeurs = { ...completerVisage(v.valeurs), ...garder };
  }
  async function relire() {
    if (occupe) return;
    try {
      const v = await api.lireVisage();
      // Une écriture lancée entre-temps rend une vue plus fraîche ; les changements en attente restent.
      if (!occupe) { recevoir(v, modifs); erreur = ''; }
    } catch (e) {
      erreur = String(e);
    }
  }
  async function ecrire(action: () => Promise<VueVisage>, fini: string, garder: Valeurs = {}) {
    occupe = true;
    erreur = message = '';
    try {
      recevoir(await action(), garder);
      message = fini;
    } catch (e) {
      erreur = String(e);
    } finally {
      occupe = false;
    }
  }

  onMount(() => {
    relire();
    if (!ecran.brut) ecran.charger();
    // Le joueur ferme le jeu puis revient ici : on relit à son retour.
    window.addEventListener('focus', relire);
    return () => window.removeEventListener('focus', relire);
  });
  $effect(suivreActions);
  /** Écrit tout de suite, sans emporter ni perdre les autres changements en attente. */
  const basculerMaintenant = (i: Interrupteur) => ecrire(i.faire, `${AIDES[i.id].nom} : ${i.allume ? 'coupé' : 'activé'}${i.id === 'foip' ? 'e' : ''}. Ça compte au prochain lancement du jeu.`, modifs);
</script>

{#snippet bascule(r: Reglage)}
  <label class="reglage">
    <input type="checkbox" checked={r.inverse ? valeurs[r.id] === 0 : valeurs[r.id] === 1}
      onchange={(e) => (valeurs[r.id] = e.currentTarget.checked !== !!r.inverse ? 1 : 0)} />
    <span>{r.nom}{#if valeurs[r.id] < 0}{" · "}<em>pas encore choisi</em>{/if}{#if r.aide}<small>{r.aide}</small>{/if}</span>
  </label>
{/snippet}
{#snippet choix(r: Reglage)}
  <div class="reglage champ">
    <span>{r.nom}{#if r.aide}<small>{r.aide}</small>{/if}</span>
    <div class="liste-choix"><ListeDeroulante nom={r.nom} choix={r.choix!.map((c) => ({ id: String(c.valeur), nom: c.nom }))} bind:value={() => String(valeurs[r.id]), (v) => (valeurs[r.id] = Number(v))} /></div>
  </div>
{/snippet}

<p class="intro">La FOIP lit ton visage avec la webcam pour animer ton personnage, et peut suivre ta tête pour regarder autour de toi. Une simple webcam suffit.</p>

{#if vue?.jeuOuvert}<div class="bloc"><Alerte>Star Citizen est ouvert. Tu peux préparer tes réglages ici, mais ferme-le pour les enregistrer.</Alerte></div>{/if}
{#if erreur}<div class="bloc"><Alerte ton="danger">{erreur}</Alerte></div>{/if}
{#if message}<div class="bloc"><Alerte ton="accent">{message}</Alerte></div>{/if}

{#if vue}
<section class="allumer">
  {#each interrupteurs(vue) as i (i.id)}
    <div class="inter">
      <span><strong>{AIDES[i.id].nom}</strong><small>{AIDES[i.id].aide}</small></span>
      <Pastille ton={i.allume ? 'ok' : 'neutre'}>{i.allume ? 'Actif' : i.id === 'foip' && actifs.foip === null ? 'Pas choisi' : 'Coupé'}</Pastille>
      <button type="button" disabled={occupe || vue.jeuOuvert} onclick={() => basculerMaintenant(i)}>{i.allume ? 'Couper' : 'Activer'}</button>
    </div>
  {/each}
  <p class="doux petit">Le Copilote ne les allume jamais de lui-même, ni ici ni au lancement.{#if vue.jeuOuvert} Pendant la partie, le suivi se coupe avec ta touche ci-dessous, et la FOIP dans le jeu : {paquet.menu_jeu}.{/if}</p>
</section>

<div class="colonnes">
  <div>
    <section>
      <header>
        <h2>Ta webcam et le jeu</h2>
        <Pastille ton={bloquants ? 'attention' : 'ok'}>{bloquants ? `${bloquants} point${bloquants > 1 ? 's' : ''} à régler` : nModifs ? 'Prêt à enregistrer' : 'Réglages prêts'}</Pastille>
      </header>
      {#if constats.length}
        <ul class="constats">
          {#each constats as c (c.id)}
            <li class={c.ton}><strong>{c.titre}</strong><p>{c.texte}</p></li>
          {/each}
        </ul>
      {:else if !actifs.foip && !actifs.suivi}
        <p class="doux">La webcam ne sert pas en jeu : il n'y a rien à régler.</p>
      {:else}
        <p class="doux">Rien ne bloque dans les réglages. En jeu, calibre ton visage une fois, regard droit et expression neutre.</p>
      {/if}
      {#if corrigeable}<p><button type="button" class="second" onclick={() => { for (const c of constats) Object.assign(valeurs, c.correction); }}>Corriger</button></p>{/if}
      <p class="doux petit">{vue.camera ? `Webcam ouverte par le jeu la dernière fois : ${vue.camera.nom}, ${vue.camera.largeur}x${vue.camera.hauteur}, ${nombre(vue.camera.ips)} images par seconde, ${vue.camera.format}.` : "Le jeu n'a pas ouvert de webcam dans ses derniers journaux."} Elle se choisit dans le jeu.</p>
    </section>

    <section>
      <h2>Essai de l'image</h2>
      <EssaiWebcam rotation={valeurs.FoIPCameraRotation} preferee={vue.camera?.nom ?? null} />
    </section>

    <section>
      <header><h2>Pendant la partie</h2><Verrou court /></header>
      <ul class="touches">
        {#each touches as t (t.id)}
          {const stick = $derived(surStick(t.id))}
          <li>
            <span>{t.nom}</span>
            {#if commande.retours[t.id]}<small class={{ ok: commande.retours[t.id].ok }} role="status">{commande.retours[t.id].texte}</small>{/if}
            {#if stick ?? t.touche}<kbd>{stick ?? t.touche}</kbd>{:else}<small>aucune touche</small>{/if}
            {#if sticks && !stick}<button type="button" onclick={() => choisirBouton(t)}>Mettre sur un stick</button>{/if}
            {#if proposee(t.id)}<button type="button" onclick={() => envoyer(t.id)}>Envoyer</button>{/if}
          </li>
        {/each}
      </ul>
    </section>
  </div>

  <div>
    <section>
      <h2>Visage</h2>
      {#each parGroupe('foip') as r (r.id)}{#if r.type === 'choix'}{@render choix(r)}{:else}{@render bascule(r)}{/if}{/each}
    </section>
    <section>
      <h2>Suivi de la tête</h2>
      {#each parGroupe('tete') as r (r.id)}{#if r.type === 'choix'}{@render choix(r)}{:else}{@render bascule(r)}{/if}{/each}
      <h3>Suivre ma tête pendant</h3>
      <div class="deux">{#each parGroupe('quand') as r (r.id)}{@render bascule(r)}{/each}</div>
    </section>
    <section>
      <h2>Sensibilité</h2>
      {#each parGroupe('finesse') as r (r.id)}
        <div class="glisse">
          <span>{r.nom}{#if r.aide}<small>{r.aide}</small>{/if}</span>
          <Curseur nom={r.nom} min={r.min} max={r.max} step={r.pas} bind:value={valeurs[r.id]} />
          <output>{nombre(valeurs[r.id])}{r.unite ?? ''}</output>
        </div>
      {/each}
      <p><button type="button" onclick={() => { for (const r of parGroupe('finesse')) valeurs[r.id] = r.defaut; }}>Sensibilité d'origine du jeu</button></p>
    </section>
  </div>
</div>

<!-- Comme dans Graphismes : la barre ne suit l'écran que s'il y a des changements à enregistrer. -->
<div class={['pied', { attente: nModifs > 0 }]}>
  <span>{nModifs ? `${nModifs} changement${nModifs > 1 ? 's' : ''} en attente` : 'Rien à enregistrer'}</span>
  {#if vue.peutRevenir}<button type="button" disabled={occupe || vue.jeuOuvert} onclick={() => ecrire(api.revenirVisage, "Tes réglages d'avant le Copilote sont remis.")}>Remettre mes réglages d'avant</button>{/if}
  <button type="button" disabled={!nModifs || occupe} onclick={() => (valeurs = { ...enPlace })}>Annuler</button>
  <button type="button" class="principal" disabled={!nModifs || occupe || vue.jeuOuvert} onclick={() => ecrire(() => api.enregistrerVisage(modifs), 'Réglages enregistrés dans le jeu. Ils comptent au prochain lancement.')}>Enregistrer dans le jeu</button>
</div>
{/if}

<style>
  h2 { font-size: var(--t-fort); margin: 0 0 var(--e-3); }
  h3 { font-size: var(--t-corps); margin: var(--e-4) 0 var(--e-1); }
  header { display: flex; align-items: center; justify-content: space-between; gap: var(--e-3); margin-bottom: var(--e-3); }
  header h2 { margin: 0; }
  .intro, .doux { color: var(--c-texte-doux); }
  .intro { max-width: 80ch; margin: 0 0 var(--e-4); }
  .allumer { display: grid; gap: var(--e-2); }
  .inter { display: flex; align-items: center; gap: var(--e-4); min-height: 48px; }
  .inter > span { flex: 1; }
  .petit { font-size: var(--t-petit); margin-bottom: 0; }
  .bloc { margin-bottom: var(--e-4); }
  .colonnes { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(480px, 100%), 1fr)); gap: 0 var(--e-4); align-items: start; }
  .colonnes > div { min-width: 0; }
  section { background: var(--plaque); box-shadow: var(--ombre-plaque); border-radius: var(--r-grand); padding: var(--e-4) var(--e-5); margin-bottom: var(--e-4); }
  small { display: block; color: var(--c-texte-discret); font-size: var(--t-legende); }
  em { font-style: normal; color: var(--c-attention-texte); font-size: var(--t-legende); }
  .constats, .touches { list-style: none; margin: 0; padding: 0; }
  .constats li { padding: var(--e-3) 0; border-bottom: 1px solid var(--c-trait); }
  .constats p { margin: 2px 0 0; color: var(--c-texte-doux); }
  .constats .danger strong { color: var(--c-danger-texte); }
  .constats .attention strong { color: var(--c-attention-texte); }
  .reglage { display: flex; align-items: center; gap: var(--e-3); min-height: 48px; padding: var(--e-1) 0; }
  label.reglage { cursor: pointer; }
  .reglage input { flex: none; }
  .champ { justify-content: space-between; }
  .champ > span { flex: 1 1 0; }
  .liste-choix { flex: 0 0 210px; }
  .deux { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 0 var(--e-4); }
  .glisse { display: grid; grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr) 4.5rem; align-items: center; gap: var(--e-4); min-height: 48px; }
  output { text-align: right; font-variant-numeric: tabular-nums; color: var(--c-texte-fort); white-space: nowrap; }
  .touches li { display: flex; align-items: center; gap: var(--e-3); min-height: 48px; border-bottom: 1px solid var(--c-trait); }
  .touches li > span { flex: 1; }
  .touches small { color: var(--c-attention-texte); }
  .touches small.ok { color: var(--c-ok-texte); }
  kbd { padding: 3px 9px; border-radius: var(--r-petit); box-shadow: inset 0 0 0 1px var(--c-trait-fort); font: inherit; font-size: var(--t-legende); color: var(--c-texte-fort); white-space: nowrap; }
  .pied { display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: var(--e-3); padding: var(--e-3) var(--e-5); border-radius: var(--r-grand); background: var(--plaque); box-shadow: inset 0 0 0 1px var(--c-trait); }
  .pied.attente { position: sticky; bottom: calc(var(--e-3) - var(--page-bas)); z-index: 5; background: var(--c-opaque); box-shadow: inset 0 0 0 1px rgba(var(--rvb-accent), 0.45), 0 12px 40px rgb(0 0 0 / 45%); }
  .pied.attente span { color: var(--c-accent-texte); font-weight: 600; }
  .pied span { margin-right: auto; color: var(--c-texte-doux); }
</style>
