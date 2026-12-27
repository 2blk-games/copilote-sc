<script lang="ts">
  // Les commandes vocales : le bouton à tenir, le micro, et un banc d'essai qui n'envoie rien au jeu.
  import { onDestroy } from 'svelte';
  import { Alerte, ListeDeroulante, Onglets, Tuile } from '@copilote/ui';
  import BoutonStick from '../composants/BoutonStick.svelte';
  import { openUrl } from '@tauri-apps/plugin-opener';
  import { api } from '../lib/api';
  import { reglages } from '../lib/reglages.svelte';
  import { lireAppui, nomRaccourci } from '../lib/raccourcis';
  import { appliquerRaccourcis, raccourcisVoulus, suspendreRaccourcis } from '../lib/raccourcis.svelte';
  import { commencer, ecoute, finir, reglerTouche } from '../lib/voix-commandes.svelte';
  import { panneMicro } from '../lib/voix-execution';
  import { moteur } from '../lib/voix.svelte';
  import { enregistrerVoix, voix } from '../lib/voix-reglages.svelte';
  import Telechargement from './Telechargement.svelte';

  const c = $derived(voix.commandes);
  const installee = $derived(!!moteur.vue?.modeles.find((m) => m.id === 'ecoute')?.present);
  const dernier = $derived(ecoute.derniers[0]);
  const force = $derived(Math.min(100, Math.round(Math.sqrt(moteur.niveau) * 180)));
  const panne = $derived(moteur.panneMicro && panneMicro(moteur.panneMicro.cause));
  const PAGES = { acces: { url: 'ms-settings:privacy-microphone', nom: 'Ouvrir l\'autorisation du micro' }, son: { url: 'ms-settings:sound', nom: 'Ouvrir les réglages de son' } };
  const occupe = $derived(ecoute.phase !== 'repos');

  const CERTITUDES = [{ id: 'souple', nom: 'Souple' }, { id: 'normale', nom: 'Normale' }, { id: 'stricte', nom: 'Stricte' }];
  const AIDE_CERTITUDE = { souple: 'Je devine plus, je me trompe plus.', normale: 'Dans le doute, je te demande de répéter.', stricte: 'Il faut dire la phrase presque mot pour mot.' };
  const REPONSES = [{ id: 'verifiee', nom: 'Vérifiée' }, { id: 'courte', nom: 'Courte' }, { id: 'bip', nom: 'Bip' }, { id: 'aucune', nom: 'Aucune' }];
  const AIDE_REPONSE = { verifiee: '« Train sorti. » une fois que le vaisseau l\'a fait.', courte: '« Reçu. »', bip: 'Un son si c\'est compris, un autre sinon.', aucune: 'Le HUD te le montre, rien ne se dit.' };

  let attend = $state(false);
  let message = $state('');
  function attendre() { attend = true; message = ''; void suspendreRaccourcis(); void api.voixTouche(null, []).catch(() => {}); }
  function cesser() { if (!attend) return; attend = false; message = ''; void appliquerRaccourcis(); void reglerTouche(); }
  onDestroy(cesser);
  function poser(t: string) { c.touche = t; enregistrerVoix(); if (attend) cesser(); else void reglerTouche(); }
  function presser(e: KeyboardEvent) {
    if (!attend) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.key === 'Escape') return cesser();
    const lu = lireAppui(e);
    if (!lu) return;
    if ('refus' in lu) { message = lu.refus; return; }
    // Windows ne dit jamais que Pause est tenue : elle remonte aussitôt.
    if (/(^|\+)(Pause|ScrollLock)$/.test(lu.touche)) { message = 'Cette touche ne peut pas être tenue. Choisis-en une autre.'; return; }
    if (raccourcisVoulus().some((r) => r.touche === lu.touche)) { message = 'Déjà prise par un raccourci du Copilote.'; return; }
    poser(lu.touche);
  }

  function tenir(e: PointerEvent) { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); void commencer(true); }
  const auClavier = (e: KeyboardEvent, bas: boolean) => { if (e.key !== ' ' && e.key !== 'Enter') return; e.preventDefault(); if (!e.repeat) void (bas ? commencer(true) : finir()); };
</script>

<svelte:window onkeydowncapture={presser} />

<Tuile etiquette="Ce que tu me demandes" icone="commandes" note={c.actives ? (moteur.ecoutePrete ? 'prêt à t\'écouter' : moteur.charge.ecoute ? 'se prépare' : null) : 'coupé'}>
  <label class="ligne maitre"><input type="checkbox" bind:checked={c.actives} onchange={enregistrerVoix} /> <b>Commandes vocales</b></label>
  <p class="doux">Tiens un bouton, dis une phrase, relâche. Une phrase lance une seule action, jamais une suite. Le micro reste fermé le reste du temps.</p>
  <Telechargement id="ecoute" quoi="Il me faut de quoi te comprendre." credit="Parakeet TDT 0.6b v3, NVIDIA (CC BY 4.0)." />
  {#if c.actives}
    <div class="grille">
      <span class="nom">Touche à tenir</span>
      <span class="reglage">
        <button type="button" class={['touche', { attend, vide: !c.touche }]} aria-label="Touche pour parler : {c.touche ? nomRaccourci(c.touche) : 'aucune'}. Changer" onclick={() => (attend ? cesser() : attendre())} onblur={cesser}>
          {attend ? 'Appuie sur la touche…' : c.touche ? nomRaccourci(c.touche) : 'Aucune'}</button>
        <button type="button" class="retirer" disabled={!c.touche} aria-label="Retirer la touche pour parler" title="Retirer" onclick={() => poser('')}>×</button>
      </span>
      {#if attend}<p class="note" role="status">{message || 'Échap pour garder la touche actuelle.'}</p>{/if}
    </div>
    {#if reglages.outils.sticks !== false}
      <div class="grille"><span class="nom">Bouton du stick</span><BoutonStick id="parler" /></div>
    {/if}
    {#if !c.touche && reglages.outils.sticks === false}<p class="c-ton-attention">Choisis une touche, sinon je ne sais pas quand t'écouter.</p>{/if}
  {/if}
</Tuile>

{#if installee}
  <Tuile etiquette="Essaie ici" icone="capteurs" note="rien ne part vers le jeu">
    <div class="banc">
      <button type="button" class={['parler', ecoute.phase]} disabled={!moteur.ecoutePrete || ecoute.phase === 'calcul'}
        onpointerdown={tenir} onpointerup={() => finir()} onpointercancel={() => finir()} onkeydown={(e) => auClavier(e, true)} onkeyup={(e) => auClavier(e, false)}>
        {#if !moteur.ecoutePrete}Je me prépare…{:else if ecoute.phase === 'ouverture'}Micro…{:else if ecoute.phase === 'ecoute'}Parle, puis relâche{:else if ecoute.phase === 'calcul'}Je réfléchis…{:else}Tiens et parle{/if}
        <span class="jauge" style:width="{occupe ? force : 0}%"></span>
      </button>
      <div class="resultat" aria-live="polite">
        {#if dernier}
          <p class="entendu">{dernier.texte ? `« ${dernier.texte} »` : dernier.suite}</p>
          {#if dernier.texte}
            <p class={dernier.commande ? 'c-ton-ok' : 'c-ton-attention'}>{dernier.commande ? dernier.commande.nom : dernier.suite}</p>
            {#if !dernier.commande && dernier.lecture?.proches[0]}<p class="doux">Le plus proche : « {dernier.lecture.proches[0].phrase} », ressemblance {Math.round(dernier.lecture.proches[0].score * 100)} %.</p>{/if}
          {/if}
        {:else}<p class="doux">Par exemple : « Sors le train », « Liste de départ » ou « Combien de carburant ? »</p>{/if}
      </div>
    </div>
    {#if panne}
      <Alerte ton="attention">
        <p>{panne.aide}</p>
        {#if moteur.panneMicro?.detail}<p class="doux">Windows dit : {moteur.panneMicro.detail}</p>{/if}
        {#if panne.page}<button type="button" class="second page" onclick={() => openUrl(PAGES[panne.page!].url)}>{PAGES[panne.page].nom}</button>{/if}
      </Alerte>
    {/if}
    {#if moteur.erreur}<Alerte ton="attention">{moteur.erreur}</Alerte>{/if}
    <div class="ligne">
      <span class="nom">Micro</span>
      <ListeDeroulante nom="Micro" value={c.micro ?? ''} choix={[{ id: '', nom: 'Celui de Windows', detail: moteur.microWindows ?? undefined }, ...moteur.micros]} onchange={(id) => { c.micro = id || null; moteur.panneMicro = null; enregistrerVoix(); }} />
    </div>
    <div class="ligne">
      <span class="nom">Certitude</span>
      <Onglets nom="Certitude" choix={CERTITUDES} actif={c.certitude} onchoisir={(id: string) => { c.certitude = id as typeof c.certitude; enregistrerVoix(); }} />
      <span class="doux">{AIDE_CERTITUDE[c.certitude]}</span>
    </div>
    <div class="ligne">
      <span class="nom">Ma réponse</span>
      <Onglets nom="Réponse" choix={REPONSES} actif={c.reponse} onchoisir={(id: string) => { c.reponse = id as typeof c.reponse; enregistrerVoix(); }} />
      <span class="doux">{AIDE_REPONSE[c.reponse]}</span>
    </div>
    <label class="ligne"><input type="checkbox" bind:checked={c.bip} onchange={enregistrerVoix} /> <span>Un petit son quand le micro s'ouvre : tu sais quand parler</span></label>
  </Tuile>
{/if}

<style>
  .ligne { display: flex; align-items: center; flex-wrap: wrap; gap: var(--e-1) var(--e-4); min-height: var(--cible); }
  label.ligne { cursor: pointer; }
  .maitre b { font-weight: 600; color: var(--c-texte-fort); }
  .nom { flex: 0 0 11em; }
  .doux { color: var(--c-texte-doux); }
  /* L'explication d'un réglage se lit sous lui, alignée sur ses boutons. */
  .ligne > .doux:not(.valeur) { flex: 1 0 100%; padding-left: calc(11em + var(--e-4)); }
  p { margin: 0; }
  .page { margin-top: var(--e-2); }
  .grille { display: grid; grid-template-columns: 11em auto; justify-content: start; align-items: center; gap: 0 var(--e-4); min-height: var(--cible); }
  .reglage { display: flex; align-items: center; gap: var(--e-2); }
  .touche { min-width: 17em; }
  .touche.vide { color: var(--c-texte-doux); }
  .touche.attend { outline: 2px solid var(--c-accent); outline-offset: 2px; }
  .retirer { min-width: var(--cible); padding: 0; background: none; box-shadow: none; color: var(--c-texte-doux); }
  .note { grid-column: 1 / -1; margin: var(--e-1) 0 0; font-size: var(--t-legende); }
  .banc { display: grid; grid-template-columns: minmax(200px, 260px) minmax(0, 1fr); gap: var(--e-5); align-items: center; }
  .parler { position: relative; overflow: hidden; min-height: 92px; font-size: var(--t-corps); font-weight: 600; touch-action: none; user-select: none; }
  .parler.ecoute { box-shadow: inset 0 0 0 1px var(--c-accent); color: var(--c-texte-fort); }
  .jauge { position: absolute; left: 0; bottom: 0; height: 5px; background: var(--c-accent); transition: width 60ms linear; }
  .resultat { display: grid; gap: var(--e-1); min-height: 76px; align-content: center; }
  .entendu { font-size: var(--t-titre); color: var(--c-texte-fort); }
  @media (max-width: 700px) { .banc { grid-template-columns: 1fr; } }
</style>
