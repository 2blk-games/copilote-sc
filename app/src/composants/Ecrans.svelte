<script lang="ts">
  // Les écrans du tableau de bord. En haut, la barre des onglets ; au milieu, l'écran : une pièce au
  // centre, des tuiles de part et d'autre, une rangée en bas ; au pied, la phrase d'état du copilote,
  // les dix voyants du vaisseau et l'état de la liaison.
  // - L'écran suit la situation (à pied, aux commandes, minage, cargaison) si « Auto » est actif ;
  //   un choix manuel reste en place jusqu'au prochain changement de situation. La raison s'affiche.
  // - Mode « Arranger » : masquer un panneau (les autres prennent la place) ou le détacher
  //   dans sa propre fenêtre, qui ne prend jamais le focus du jeu.
  import { Onglets, Pastille, Logo, Icone, formatNombre } from '@copilote/ui';
  import { etat } from '../lib/etat.svelte';
  import { api } from '../lib/api';
  import { auVolant } from '../lib/vehicule-sol';
  import { ECRANS, PANNEAUX, panneauxDe, type Panneau } from '../lib/ecrans';
  import { alerteTenue, chargerTenue } from '../lib/tenue.svelte';
  import { ecranAuto, raisonEcranAuto, phraseEtat, VOYANTS } from '@copilote/domaine';
  import { horloge } from '../lib/etat.svelte';
  import { reglages, enregistrer, estMasque, basculerMasque } from '../lib/reglages.svelte';
  import type { Snippet } from 'svelte';

  let { outils, avis, marque = false, actif = $bindable('general') }: { outils?: Snippet; avis?: Snippet; marque?: boolean; actif?: string } = $props();

  let arranger = $state(false);
  let derniereCible: string | null = null;
  let raison = $state<string | null>(null);

  // L'écran suit la situation (à pied, aux commandes, combat, minage, cargaison achetée) ;
  // il ne bouge que quand la situation change, pas à chaque mise à jour.
  $effect(() => {
    const cible = ecranAuto(etat, horloge.maintenant);
    if (cible === derniereCible) return;
    derniereCible = cible;
    if (reglages.ongletAuto && cible) {
      actif = cible;
      raison = raisonEcranAuto(etat, horloge.maintenant);
    }
  });

  const ecran = $derived(ECRANS.find((e) => e.id === actif) ?? ECRANS[0]);
  const vus = (liste: string[] | undefined) => (liste ?? []).filter((p) => !estMasque(ecran.id, p));
  const haut = $derived(ecran.haut && !estMasque(ecran.id, ecran.haut) ? ecran.haut : null);
  const centre = $derived(ecran.centre && !estMasque(ecran.id, ecran.centre) ? ecran.centre : null);
  const gauche = $derived(vus(ecran.gauche));
  const droite = $derived(vus(ecran.droite));
  const bas = $derived(vus(ecran.bas));
  const masques = $derived(panneauxDe(ecran).filter((p) => estMasque(ecran.id, p)));
  const rien = $derived(!haut && !centre && !gauche.length && !droite.length && !bas.length);
  const missile = $derived(etat.alarmes?.misl === 'majeur');
  // la répartition voulue de la rangée du bas ne vaut que si tous ses panneaux sont là
  const basColonnes = $derived(ecran.basColonnes && bas.length === (ecran.bas?.length ?? 0) ? ecran.basColonnes : null);

  chargerTenue();
  const phrase = $derived(phraseEtat(etat, alerteTenue()));
  const SIEGES = { pied: 'À pied', eva: 'Dans le vide', pilote: 'Pilote', tourelle: 'Tourelle', equipage: 'Équipage', assis: 'Passager' } as const;
  const liaison = $derived(
    etat.mode === 'demo' ? { texte: 'Démo, partie simulée', ton: 'accent' } :
    etat.connexions.telemetrie === 'connectee' ? { texte: 'Relié au jeu', ton: 'ok' } :
    etat.connexions.telemetrie === 'refusee' ? { texte: 'Mot de passe refusé', ton: 'attention' } :
    { texte: etat.connexions.gamelog === 'lecture' ? 'Journal du jeu seul' : 'En attente du jeu', ton: 'neutre' },
  );
  const heure = $derived(new Date(horloge.maintenant).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }));
  const pc = (x: number) => Math.round(x * 100);
</script>

{#snippet panneau(P: Panneau)}
  <div class="case-panneau">
    {#if arranger}
      <div class="barre">
        <span>{P.nom}</span>
        <button type="button" class="petit" onclick={() => api.ouvrirFenetre('panneau-' + P.id)}><Icone nom="detacher" taille={14} />Détacher</button>
        <button type="button" class="petit" onclick={() => basculerMasque(ecran.id, P.id)}><Icone nom="masquer" taille={14} />Masquer</button>
      </div>
    {/if}
    <P.composant {...P.props ?? {}} />
  </div>
{/snippet}

<div class={{ ecrans: true, missile }}>
  <header class="haut">
    {#if marque}<span class="marque"><Logo taille={28} /></span>{/if}
    <Onglets nom="Écrans" forme="onglets" choix={ECRANS} {actif} onchoisir={(id: string) => { actif = id; raison = null; }} />
    {#if raison && reglages.ongletAuto}<span class="raison"><Icone nom="auto" taille={14} />Ouvert seul : {raison}</span>{/if}
    <div class="droite">
      {#if etat.pied}
        <span class="vitaux" title="Tes vitaux : pouls, soif, faim">
          <span><Icone nom="coeur" taille={14} />{etat.pied.poulsBpm > 0 ? Math.round(etat.pied.poulsBpm) : '—'}</span>
          {#if etat.pied.soif != null}<span class={{ bas: etat.pied.soif < 0.25 }}><Icone nom="soif" taille={14} />{pc(etat.pied.soif)} %</span>{/if}
          {#if etat.pied.faim != null}<span class={{ bas: etat.pied.faim < 0.25 }}><Icone nom="faim" taille={14} />{pc(etat.pied.faim)} %</span>{/if}
        </span>
      {/if}
      <label class="auto" title="Change d'écran tout seul quand tu passes à pied, aux commandes, en minage ou que tu charges une cargaison">
        <input type="checkbox" bind:checked={reglages.ongletAuto} onchange={enregistrer} /> Auto
      </label>
      <button type="button" class={['petit', { actif: arranger }]} onclick={() => (arranger = !arranger)}>{arranger ? 'Terminé' : 'Arranger'}</button>
      {@render outils?.()}
    </div>
  </header>

  <div class="corps">
    {@render avis?.()}
    {#if arranger && masques.length}
      <p class="masques">Masqués :
        {#each masques as id (id)}<button type="button" class="petit" onclick={() => basculerMasque(ecran.id, id)}>Remettre {PANNEAUX[id]?.nom ?? id}</button>{/each}
      </p>
    {/if}

    {#key ecran.id}
      {#if haut}{@render panneau(PANNEAUX[haut])}{/if}
      {#if bas.length && !centre && !gauche.length && !droite.length}
        <div class="bas seul">{#each bas as id (id)}{@render panneau(PANNEAUX[id])}{/each}</div>
      {:else}
        {#if bas.length && !centre}
          <div class="bas grand">{#each bas as id (id)}{@render panneau(PANNEAUX[id])}{/each}</div>
        {/if}
        {#if centre || gauche.length || droite.length}
          <div class={{ scene: true, plein: ecran.plein, cale: ecran.hautColonnes, 'sans-centre': !centre, 'sans-gauche': !gauche.length, 'sans-droite': !droite.length }}>
            {#if gauche.length}<div class="colonne">{#each gauche as id (id)}{@render panneau(PANNEAUX[id])}{/each}</div>{/if}
            {#if centre}<div class="centre">{@render panneau(PANNEAUX[centre])}</div>{/if}
            {#if droite.length}<div class="colonne">{#each droite as id (id)}{@render panneau(PANNEAUX[id])}{/each}</div>{/if}
          </div>
        {/if}
        {#if bas.length && centre}
          <div class={{ bas: true, plein: ecran.plein }} style:grid-template-columns={basColonnes}>{#each bas as id (id)}{@render panneau(PANNEAUX[id])}{/each}</div>
        {/if}
      {/if}
      {#if rien}
        <p class="c-vide">Tous les panneaux de cet écran sont masqués. Clique « Arranger » pour les remettre.</p>
      {/if}
    {/key}
  </div>

  <footer class="pied">
    <span class={['phrase', phrase.ton]} role="status">
      <i class={{ 'c-pouls': phrase.urgent }} aria-hidden="true"></i><b>{phrase.mot}</b><span>{phrase.texte}</span>
    </span>
    {#if etat.alarmes}
      <ul class="voyants" aria-label="Alarmes du vaisseau">
        {#each VOYANTS as vy (vy.cle)}
          {const niveau = $derived(etat.alarmes[vy.cle])}
          <li class={niveau} aria-label="{vy.phrase}{niveau === 'majeur' ? ', alerte grave' : niveau === 'mineur' ? ', alerte' : niveau === 'off' ? ', éteint' : ''}">{vy.court}</li>
        {/each}
      </ul>
    {/if}
    <div class="fin">
      {#if etat.contexte}<span><Icone nom="siege" taille={14} />{auVolant(etat) ? 'Au volant' : SIEGES[etat.contexte]}</span>{/if}
      <span class="liaison {liaison.ton}"><i aria-hidden="true"></i>{liaison.texte}</span>
      {#if etat.solde}<span><Icone nom="solde" taille={14} />{formatNombre(etat.solde.aUEC)} aUEC</span>{/if}
      <span class="heure">{heure}</span>
    </div>
  </footer>
</div>

<style>
  .ecrans { container: ecrans / inline-size; position: relative; display: flex; flex-direction: column; height: 100%; min-height: 0; }
  /* Alerte missile : le tour de l'écran rougit, sans clignoter. */
  .ecrans.missile::after { content: ''; position: absolute; inset: 0; pointer-events: none; box-shadow: inset 0 0 0 2px var(--c-danger), inset 0 0 140px rgba(255, 107, 132, 0.3); z-index: 10; }

  .haut { flex: none; display: flex; align-items: center; gap: var(--e-3); height: 52px; padding: 0 16px 0 6px; border-bottom: 1px solid var(--c-trait); background: rgba(8, 14, 27, 0.55); white-space: nowrap; }
  .marque { display: grid; place-items: center; padding: 0 6px 0 8px; }
  .raison { display: inline-flex; align-items: center; gap: 7px; height: 26px; padding: 0 10px; border-radius: var(--r-petit); box-shadow: inset 0 0 0 1px rgba(var(--rvb-accent), 0.4); background: var(--c-accent-fond); color: var(--c-accent-texte); font-size: var(--t-mini); overflow: hidden; text-overflow: ellipsis; }
  .droite { margin-left: auto; display: flex; align-items: center; gap: var(--e-2); }
  .vitaux { display: inline-flex; align-items: center; gap: 12px; margin-right: 6px; font-size: var(--t-legende); font-variant-numeric: tabular-nums; color: var(--c-texte); }
  .vitaux span { display: inline-flex; align-items: center; gap: 5px; }
  .vitaux :global(svg) { color: var(--c-texte-doux); }
  .vitaux .bas { color: var(--c-attention); }
  .vitaux .bas :global(svg) { color: var(--c-attention); }
  .auto { display: flex; align-items: center; gap: 7px; margin-right: 4px; color: var(--c-texte-doux); font-size: var(--t-mini); cursor: pointer; }

  .corps { flex: 1; min-height: 0; overflow: auto; display: flex; flex-direction: column; gap: var(--e-3); padding: 12px 16px; container-type: inline-size; }

  /* La scène : tuiles, pièce centrale, tuiles. */
  .scene { flex: 1; display: grid; grid-template-columns: minmax(280px, 372px) minmax(0, 1fr) minmax(280px, 372px); gap: var(--e-3); align-items: start; min-height: 0; }
  .scene.sans-gauche { grid-template-columns: minmax(0, 1fr) minmax(280px, 372px); }
  .scene.sans-droite { grid-template-columns: minmax(280px, 372px) minmax(0, 1fr); }
  .scene.sans-gauche.sans-droite { grid-template-columns: 1fr; }
  .scene.sans-centre { grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); flex: none; }
  .colonne { display: flex; flex-direction: column; gap: var(--e-3); min-width: 0; min-height: 0; }
  .centre { min-width: 0; align-self: center; }
  /* Les tuiles d'un même écran finissent sur la même ligne : la dernière case de chaque pile prend le reste. */
  .case-panneau > :global(:last-child) { flex: 1 1 auto; }
  .scene.sans-centre { align-items: stretch; }
  .scene.sans-centre .case-panneau { flex: 1 1 auto; }
  .scene.cale { flex: 1 0 auto; align-items: stretch; }
  .scene.cale .centre { align-self: stretch; display: flex; }
  .scene.cale .centre .case-panneau, .scene.cale .colonne .case-panneau:nth-child(2), .scene.cale .colonne .case-panneau:only-child { flex: 1 1 auto; }
  .bas { display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: var(--e-3); align-items: stretch; }
  .bas.grand { flex: 1 0 auto; }
  .bas.seul { flex: 1; grid-template-columns: 1fr; align-items: stretch; min-height: 0; }
  .case-panneau { display: flex; flex-direction: column; gap: 6px; min-width: 0; min-height: 0; }

  /* Écran plein : un tableau de bord qui tient dans la fenêtre. Les colonnes s'étirent, la rangée du bas est fixe. */
  .scene.plein { align-items: stretch; min-height: 420px; }
  .scene.plein .centre { align-self: stretch; display: flex; }
  .scene.plein .case-panneau { flex: 1 1 auto; }
  .scene.plein .colonne .case-panneau:not(:only-child) { flex: 0 0 auto; }
  .scene.plein .colonne .case-panneau:nth-child(2):not(:last-child), .scene.plein .colonne .case-panneau:only-child { flex: 1 1 0; }
  .scene.plein .case-panneau > :global(:last-child) { flex: 1; min-height: 0; }
  .bas.plein { flex: none; height: 248px; align-items: stretch; }
  .bas.plein .case-panneau > :global(:last-child) { flex: 1; min-height: 0; }

  .barre { display: flex; align-items: center; gap: 6px; padding: 0 2px; }
  .barre span { flex: 1; font-size: var(--t-mini); font-weight: 600; letter-spacing: var(--capitales); text-transform: uppercase; color: var(--c-accent-texte); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .barre button, .droite :global(button) { display: inline-flex; align-items: center; gap: 6px; white-space: nowrap; }
  .droite :global(button) { min-height: 32px; padding: 0 11px; font-size: var(--t-mini); }
  .masques { display: flex; align-items: center; gap: var(--e-2); flex-wrap: wrap; margin: 0; color: var(--c-texte-doux); font-size: var(--t-petit); }

  .pied { flex: none; display: flex; align-items: center; gap: var(--e-4); height: 40px; padding: 0 16px; border-top: 1px solid var(--c-trait); background: rgba(8, 14, 27, 0.82); font-size: var(--t-mini); white-space: nowrap; }
  .phrase { display: inline-flex; align-items: center; gap: 8px; min-width: 0; color: var(--c-texte-doux); }
  .phrase i { flex: none; width: 8px; height: 8px; border-radius: 50%; background: var(--c-texte-discret); }
  .phrase b { font-weight: 600; letter-spacing: 0.07em; text-transform: uppercase; color: var(--c-texte); }
  .phrase span { overflow: hidden; text-overflow: ellipsis; }
  .phrase.ok i { background: var(--c-ok); box-shadow: 0 0 8px var(--c-ok); }
  .phrase.ok b { color: var(--c-ok); }
  .phrase.attention i { background: var(--c-attention); box-shadow: 0 0 8px var(--c-attention); }
  .phrase.attention b, .phrase.attention span { color: var(--c-attention); }
  .phrase.danger i { background: var(--c-danger); box-shadow: 0 0 8px var(--c-danger); }
  .phrase.danger b, .phrase.danger span { color: var(--c-danger-texte); }
  .voyants { list-style: none; margin: 0 auto; padding: 0; display: flex; gap: 5px; }
  .voyants li { display: grid; place-items: center; width: 66px; height: 26px; border-radius: var(--r-petit); box-shadow: inset 0 0 0 1px var(--c-trait); color: var(--c-texte-doux); transition: background 200ms, color 200ms; }
  .voyants li.off { color: var(--c-texte-discret); opacity: 0.6; }
  .voyants li.mineur { box-shadow: inset 0 0 0 1px var(--c-attention); background: var(--c-attention-fond); color: var(--c-attention-texte); font-weight: 600; }
  .voyants li.majeur { box-shadow: none; background: rgba(255, 107, 132, 0.88); color: #fff; font-weight: 600; }
  .fin { margin-left: auto; display: flex; align-items: center; gap: var(--e-4); color: var(--c-texte); }
  .voyants + .fin { margin-left: 0; }
  .fin > span { display: inline-flex; align-items: center; gap: 6px; }
  .fin :global(svg) { color: var(--c-texte-doux); }
  .liaison i { width: 7px; height: 7px; border-radius: 50%; background: var(--c-texte-discret); }
  .liaison.ok i { background: var(--c-ok); }
  .liaison.accent i { background: var(--c-accent); }
  .liaison.attention i { background: var(--c-attention); border-radius: 1px; }
  .heure { font-variant-numeric: tabular-nums; color: var(--c-texte-doux); }

  /* Fenêtre étroite : la pièce centrale d'abord, les tuiles dessous ; le pied garde l'essentiel. */
  @container (max-width: 1040px) {
    .scene, .scene.sans-gauche, .scene.sans-droite { grid-template-columns: 1fr; }
    /* Une seule pile qui défile : rien ne se tasse ni ne se recouvre. */
    .corps > * { flex: none; }
    .scene.plein { min-height: 0; flex: none; }
    .scene.plein .centre { min-height: 420px; }
    .scene.plein .colonne .case-panneau, .scene.plein .colonne .case-panneau:not(:only-child), .scene.plein .colonne .case-panneau:nth-child(2):not(:last-child), .scene.plein .colonne .case-panneau:only-child { flex: none; }
    .centre { order: -1; }
    .bas.plein { height: auto; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)) !important; }
  }
  /* Le haut de page ne se tasse jamais, à toute largeur. */
  .corps > .case-panneau { flex: none; }
  @container ecrans (max-width: 1040px) {
    .vitaux { display: none; }
  }
  @container ecrans (max-width: 1280px) {
    .raison, .voyants li:not(.mineur):not(.majeur) { display: none; }
  }
</style>
