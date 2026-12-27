<script lang="ts">
  // Ce que le Copilote dit de lui-même : combien, comment, et avec quelle voix.
  import { ListeDeroulante, Onglets, Tuile } from '@copilote/ui';
  import { NIVEAUX, TOUTES_ANNONCES, type Niveau } from '@copilote/voix';
  import { annonceSeDit, bavardageVaisseau, doublonsDuVaisseau, REGLAGES_JEU } from '../lib/ordinateur-de-bord.svelte';
  import { dire, moteur, voixWindows } from '../lib/voix.svelte';
  import { enregistrerVoix, voix } from '../lib/voix-reglages.svelte';
  import Telechargement from './Telechargement.svelte';

  const niveau = $derived(NIVEAUX.find((n) => n.id === voix.niveau)!);
  const compte = $derived(TOUTES_ANNONCES.filter((a) => annonceSeDit(a)).length);
  const exemple = $derived(TOUTES_ANNONCES.find((a) => a.id === 'saut_parti')!.exemple[voix.phrases === 'completes' ? 'complet' : 'court']);
  const verbosite = REGLAGES_JEU.verbosite;
  const tus = $derived(TOUTES_ANNONCES.filter((a) => doublonsDuVaisseau().has(a.id)).map((a) => a.nom.toLowerCase()).join(' ; '));
  const naturelle = $derived(voix.moteur === 'naturelle');
  const installee = $derived(!!moteur.vue?.modeles.find((m) => m.id === 'voix')?.present);

  // Les voix de Windows arrivent un peu après l'ouverture de la page.
  let deWindows = $state(voixWindows());
  $effect(() => {
    if (!('speechSynthesis' in window)) return;
    const relire = () => (deWindows = voixWindows());
    speechSynthesis.addEventListener('voiceschanged', relire);
    return () => speechSynthesis.removeEventListener('voiceschanged', relire);
  });
  const nomWindows = (n: string) => n.replace(/^Microsoft /, '').replace(/ - .*$/, '');

  function choisirTimbre(i: number) {
    voix.timbre = i;
    enregistrerVoix();
    dire('Train rentré, prêt à partir.', { urgent: true, timbre: i, unique: false });
  }
</script>

<Tuile etiquette="Ce que je te dis" icone="copilote" note={voix.active ? `${compte} annonces sur ${TOUTES_ANNONCES.length}` : 'coupé'}>
  <label class="ligne maitre"><input type="checkbox" bind:checked={voix.active} onchange={enregistrerVoix} /> <b>Le Copilote parle pendant que tu joues</b></label>
  {#if voix.active}
    <div class="ligne">
      <span class="nom">Bavardage</span>
      <Onglets nom="Bavardage" choix={NIVEAUX} actif={voix.niveau} onchoisir={(id: string) => { voix.niveau = id as Niveau; enregistrerVoix(); }} />
      <span class="doux">{niveau.aide}</span>
    </div>
    <div class="ligne">
      <span class="nom">Phrases</span>
      <Onglets nom="Longueur des phrases" choix={[{ id: 'courtes', nom: 'Courtes' }, { id: 'completes', nom: 'Complètes' }]} actif={voix.phrases} onchoisir={(id: string) => { voix.phrases = id as typeof voix.phrases; enregistrerVoix(); }} />
      <span class="doux">« {exemple} »</span>
    </div>
    <label class="ligne">
      <span class="nom">Pause entre deux annonces</span>
      <span class="curseur"><input type="range" min="0" max="60" step="5" bind:value={voix.ecart} style:--p={voix.ecart / 0.6} onchange={enregistrerVoix} /></span>
      <span class="doux valeur">{voix.ecart ? `${voix.ecart} s au moins` : 'aucune'}</span>
    </label>
    <label class="ligne"><input type="checkbox" bind:checked={voix.laisserParlerVaisseau} onchange={enregistrerVoix} /> <span>Ne pas répéter ce que dit déjà le vaisseau</span>
      <span class="doux">{#if !voix.laisserParlerVaisseau}Je dis tout, même ce que le vaisseau annonce.{:else if tus}Je lui laisse : {tus}. Tu peux en recocher dans la liste plus bas.{:else}Sa voix est coupée dans le jeu, je dis donc tout.{/if}</span></label>
    <p class="doux petit">Tu préfères l'inverse ? Dans les options audio du jeu, « {verbosite.nom_jeu} » est sur {verbosite.niveaux[bavardageVaisseau()] ?? 'un niveau inconnu'}. À un niveau plus bas, il en dit moins et je prends le relais. « {REGLAGES_JEU.volume.nom_jeu} » règle sa voix à part.</p>
    <label class="ligne"><input type="checkbox" bind:checked={voix.calmeEnCombat} onchange={enregistrerVoix} /> <span>En combat, seulement les dangers</span></label>
    <p class="doux petit">Un danger passe toujours tout de suite, même pendant la pause ou une autre phrase.</p>
  {/if}
</Tuile>

<Tuile etiquette="Ma voix" icone="capteurs" note={naturelle ? (moteur.voixPrete ? 'prête' : moteur.charge.voix ? 'se prépare' : null) : 'voix de Windows'}>
  <div class="ligne">
    <span class="nom">Voix</span>
    <Onglets nom="Voix" choix={[{ id: 'windows', nom: 'De Windows' }, { id: 'naturelle', nom: 'Naturelle' }]} actif={voix.moteur} onchoisir={(id: string) => { voix.moteur = id as typeof voix.moteur; enregistrerVoix(); }} />
  </div>
  {#if naturelle}
    {#if installee}
      <div class="timbres" role="group" aria-label="Timbre">
        {#each { length: 10 } as _, i (i)}
          <button type="button" class={{ actif: voix.timbre === i }} aria-pressed={voix.timbre === i} onclick={() => choisirTimbre(i)}>Voix {i + 1}</button>
        {/each}
      </div>
      <p class="doux petit">Clique pour écouter. Les premières sont plus aiguës, les dernières plus graves.</p>
    {/if}
    <Telechargement id="voix" quoi="Une voix plus naturelle, dix timbres." credit="Supertonic 3 (modèle sous licence OpenRAIL-M)." />
  {:else if deWindows.length > 1}
    <div class="ligne">
      <span class="nom">Laquelle</span>
      <ListeDeroulante nom="Voix de Windows" value={voix.voixWindows ?? deWindows[0].name} choix={deWindows.map((v) => ({ id: v.name, nom: nomWindows(v.name) }))} onchange={(id) => { voix.voixWindows = id; enregistrerVoix(); dire('Train rentré, prêt à partir.', { urgent: true }); }} />
    </div>
  {:else if !deWindows.length}
    <p class="c-ton-attention">Aucune voix française dans ce Windows. Prends la voix naturelle, ou ajoute-en une dans Windows : Paramètres › Heure et langue › Voix.</p>
  {/if}
  <label class="ligne">
    <span class="nom">Vitesse</span>
    <span class="curseur"><input type="range" min="0.8" max="1.5" step="0.05" bind:value={voix.vitesse} style:--p={(voix.vitesse - 0.8) / 0.007} onchange={enregistrerVoix} /></span>
    <span class="doux valeur">× {voix.vitesse.toLocaleString('fr-FR')}</span>
  </label>
  <label class="ligne">
    <span class="nom">Volume</span>
    <span class="curseur"><input type="range" min="0" max="1" step="0.05" bind:value={voix.volume} style:--p={voix.volume * 100} onchange={enregistrerVoix} /></span>
    <span class="doux valeur">{Math.round(voix.volume * 100)} %</span>
  </label>
  {#if naturelle && installee && moteur.sorties.length}
    <div class="ligne">
      <span class="nom">Sortie</span>
      <ListeDeroulante nom="Sortie audio" value={voix.sortie ?? ''} choix={[{ id: '', nom: 'Celle de Windows', detail: moteur.sortieWindows ?? undefined }, ...moteur.sorties]} onchange={(id) => { voix.sortie = id || null; enregistrerVoix(); }} />
    </div>
  {/if}
  <p><button type="button" onclick={() => dire(voix.phrases === 'completes' ? 'C\'est parti pour Lorville, arrivée dans deux minutes.' : 'Saut, deux minutes.', { urgent: true })}>Écouter</button></p>
</Tuile>

<style>
  .ligne { display: flex; align-items: center; flex-wrap: wrap; gap: var(--e-1) var(--e-4); min-height: var(--cible); }
  label.ligne { cursor: pointer; }
  .maitre b { font-weight: 600; color: var(--c-texte-fort); }
  .nom { flex: 0 0 11em; }
  .doux { color: var(--c-texte-doux); }
  /* L'explication d'un réglage se lit sous lui, alignée sur ses boutons. */
  .ligne > .doux:not(.valeur) { flex: 1 0 100%; padding-left: calc(11em + var(--e-4)); }
  .petit { margin: 0; font-size: var(--t-legende); }
  .curseur { flex: 1 1 180px; max-width: 340px; }
  .valeur { min-width: 7em; font-variant-numeric: tabular-nums; }
  .timbres { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: var(--e-2); }
  .timbres button { min-width: 0; padding: 0 var(--e-2); }
  .timbres .actif { background: var(--c-accent-fond); box-shadow: inset 0 0 0 1px var(--c-accent); color: var(--c-texte-fort); }
  p { margin: 0; }
</style>
