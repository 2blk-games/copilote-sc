<script lang="ts">
  // Écran Lancement : un bouton prépare tout dans l'ordre. Même gabarit que les autres écrans : la situation
  // en haut, les étapes à gauche, l'étape choisie à droite avec ses gestes.
  import BugsConnus from '../composants/BugsConnus.svelte';
  import { onMount } from 'svelte';
  import { Icone, Pastille, type Ton, fleches } from '@copilote/ui';
  import { deroule } from '../lancement/deroule.svelte';
  import { lancement } from '../lancement/etat.svelte';
  import { etapes } from '../lancement/etapes';
  import type { Statut } from '../lancement/sequence';

  let ouverte = $state<string | null>(null);
  onMount(() => { deroule.verifierTout(); });

  const TONS: Record<Statut, string> = { pret: 'ok', a_faire: 'accent', attention: 'attention', probleme: 'danger', absent: 'eteint' };
  const PASTILLES: Record<Statut, Ton> = { pret: 'ok', a_faire: 'accent', attention: 'attention', probleme: 'danger', absent: 'neutre' };
  const MOTS: Record<Statut, string> = { pret: 'Prêt', a_faire: 'À faire', attention: 'À voir', probleme: 'Bloqué', absent: 'Absent' };
  const lisibles = $derived(etapes().map((e) => ({ e, saute: lancement.saute(e.id), c: deroule.constats[e.id], tourne: deroule.encours.includes(e.id) })));
  const comptees = $derived(lisibles.filter((x) => x.c && x.c.statut !== 'absent'));
  const pretes = $derived(comptees.filter((x) => x.c.statut === 'pret').length);
  const restantes = $derived(comptees.filter((x) => x.c.statut !== 'pret'));
  const phrase = $derived.by(() => {
    const enCours = lisibles.find((x) => x.tourne);
    if (enCours) return `${enCours.e.nom}…`;
    if (deroule.bilan?.arret) return `Arrêté à l'étape ${deroule.bilan.arret} : règle-la à droite, puis relance.`;
    if (deroule.bilan) {
      const reste = restantes.filter((x) => x.e.id !== 'jeu' || lancement.reglages.lanceur);
      return reste.length ? `Préparé. Reste à voir : ${reste.map((x) => x.e.nom).join(', ')}.` : 'Tout est prêt. Bon vol.';
    }
    if (!comptees.length) return 'Lecture de ton installation…';
    if (!restantes.length) return 'Tout est prêt.';
    return `Reste à voir : ${restantes.map((x) => x.e.nom).join(', ')}.`;
  });
  // Sans choix du joueur, la fiche montre la première étape qui demande quelque chose.
  const courante = $derived(lisibles.find((x) => x.e.id === ouverte) ?? restantes[0] ?? lisibles[0]);
  // Un arrêt montre l'étape en cause ; à la fin, l'essai des sticks s'affiche pour confirmer.
  $effect(() => {
    const b = deroule.bilan;
    if (b) ouverte = b.arret ? (etapes().find((e) => e.nom === b.arret)?.id ?? null) : deroule.constats.essai && deroule.constats.essai.statut !== 'absent' ? 'essai' : null;
  });
</script>

<div class="ecran">
  <header>
    <h1>Lancement</h1>
    <span class="c-legende">Le Copilote prépare ton PC. Le bouton « Launch Game » reste à toi.</span>
  </header>
  <BugsConnus ecran="lancement" />

  <section class="situation c-plaque" aria-label="Où en est la préparation">
    <div class="compte">
      <span class="c-mot">Étapes prêtes</span>
      <span class="c-n2">{comptees.length ? pretes : '–'}<span class="c-unite">sur {comptees.length || '–'}</span></span>
      <span class={['c-barre', { ok: comptees.length > 0 && pretes === comptees.length }]} style:--p={comptees.length ? Math.round((pretes / comptees.length) * 100) : 0}><i></i></span>
    </div>
    <div class="suite">
      <p role="status">{phrase}</p>
      <div class="reglages">
        <label><input type="checkbox" bind:checked={lancement.reglages.lanceur} onchange={() => lancement.garderReglages()} /> Finir en ouvrant le lanceur RSI</label>
        <label><input type="checkbox" bind:checked={lancement.reglages.auto} onchange={() => lancement.garderReglages()} /> Tout préparer dès que j'ouvre le Copilote</label>
      </div>
    </div>
    <div class="actions">
      <button type="button" class="principal grand" disabled={deroule.tourne} onclick={() => deroule.tout()}>{lancement.reglages.lanceur ? 'Préparer et lancer' : 'Tout préparer'}</button>
      <button type="button" class="lien" disabled={deroule.tourne} onclick={() => deroule.verifierTout()}>Vérifier de nouveau</button>
    </div>
  </section>

  <div class="deux">
    <ol class="c-defile" {@attach fleches} aria-label="Étapes du lancement">
      {#each lisibles as { e, c, tourne, saute }, i (e.id)}
        {const choisie = $derived(courante?.e.id === e.id)}
        <li>
          <button type="button" class={['etape', { choisie, saute }]} aria-current={choisie} onclick={() => (ouverte = e.id)}>
            <span class={['rond', tourne ? 'tourne' : c ? TONS[c.statut] : 'eteint']}>{#if c?.statut === 'pret' && !tourne}<Icone nom="fait" taille={14} />{:else if !tourne}{i + 1}{/if}</span>
            <span class="quoi">
              <b>{e.nom}</b>
              {#if e.signal?.() && !saute}<span class="c-ton-accent signal">{e.signal()}</span>{/if}
              <span class="resume">{tourne ? 'Vérification…' : saute ? 'Laissée de côté' : (c?.resume ?? '')}</span>
            </span>
            <span class={['c-mot', c && !tourne ? `c-ton-${TONS[c.statut]}` : '']}>{c && !tourne ? MOTS[c.statut] : ''}</span>
          </button>
        </li>
      {/each}
    </ol>

    {#if courante}
      {const { e, c, tourne, saute } = $derived(courante)}
      <article class="fiche c-plaque" aria-label="Détail de l'étape">
        <header>
          <span class="c-mot">Étape {lisibles.indexOf(courante) + 1} sur {lisibles.length}</span>
          <h2>{e.nom}</h2>
          <p class="resume">{tourne ? 'Vérification…' : saute ? 'Laissée de côté : le Copilote ne la regarde plus.' : (c?.resume ?? '')}</p>
          {#if c && !tourne}<div class="pastilles"><Pastille ton={PASTILLES[c.statut]}>{MOTS[c.statut]}</Pastille></div>{/if}
        </header>
        <section>
          <h3 class="c-mot">À quoi ça sert</h3>
          <p>{e.pourquoi}</p>
        </section>
        {#if c?.detail || c?.statut === 'a_faire' && e.preparer || c?.corrections?.length}
          <section>
            <h3 class="c-mot">Ce qu'il y a à faire</h3>
            {#if c?.detail}<p>{c.detail}</p>{/if}
            {#if c?.statut === 'a_faire' && e.preparer || c?.corrections?.length}
              <div class="gestes">
                {#if c?.statut === 'a_faire' && e.preparer}<button type="button" class="second" disabled={deroule.tourne} onclick={() => deroule.une(e)}>Régler cette étape</button>{/if}
                {#each c?.corrections ?? [] as k (k.nom)}<button type="button" class={{ danger: k.danger }} disabled={deroule.tourne} onclick={() => deroule.geste(e.id, k.faire)}>{k.nom}</button>{/each}
              </div>
            {/if}
          </section>
        {/if}
        {#if e.panneau && !saute}
          {#key e.id}
            <section class="panneau">
              <e.panneau agir={(faire) => deroule.geste(e.id, faire)} />
            </section>
          {/key}
        {/if}
        {#if e.id !== 'jeu'}
          <p class="passer"><button type="button" class="lien" disabled={deroule.tourne} onclick={() => { ouverte = e.id; deroule.sauter(e.id, !saute); }}>{saute ? 'Reprendre cette étape' : 'Ne plus faire cette étape'}</button></p>
        {/if}
      </article>
    {/if}
  </div>
</div>

<style>
  .ecran { height: calc(100 * var(--vh, 1vh) - var(--page-haut) - var(--page-bas)); display: flex; flex-direction: column; gap: var(--e-4); container-type: inline-size; }
  .ecran > header { flex: none; display: flex; align-items: center; gap: var(--e-5); flex-wrap: wrap; }
  .ecran > header .c-legende { margin-left: auto; }
  h1 { margin: 0; }

  .situation { flex: none; display: grid; grid-template-columns: 220px minmax(0, 1fr) max-content; align-items: center; gap: var(--e-4) var(--e-6); padding: var(--e-4) var(--e-5); }
  .compte { display: flex; flex-direction: column; gap: 9px; }
  .suite { min-width: 0; display: flex; flex-direction: column; gap: 12px; }
  .suite p { margin: 0; font-size: var(--t-titre); font-stretch: var(--etroit); font-weight: 600; line-height: 1.25; color: var(--c-texte-fort); }
  .reglages { display: flex; flex-wrap: wrap; gap: 10px 28px; font-size: var(--t-petit); }
  .reglages label { display: inline-flex; align-items: center; gap: 9px; cursor: pointer; }
  .actions { display: flex; flex-direction: column; align-items: flex-end; gap: 10px; }
  .grand { min-height: 56px; padding: 0 32px; font-size: var(--t-corps); }

  .deux { flex: 1; min-height: 0; display: grid; grid-template-columns: minmax(400px, 1fr) minmax(0, 1.35fr); gap: var(--e-5); }
  ol { min-height: 0; overflow: auto; margin: 0; padding: 0 6px 2px 0; list-style: none; display: flex; flex-direction: column; gap: 8px; }
  .etape {
    display: grid; grid-template-columns: 26px minmax(0, 1fr) max-content; align-items: center; gap: var(--e-4);
    width: 100%; min-height: 68px; padding: 10px 20px 10px 18px; border-radius: var(--r-grand); background: var(--plaque); box-shadow: inset 0 0 0 1px var(--c-trait);
    text-align: left; font-weight: 400; font-size: var(--t-petit); color: var(--c-texte);
  }
  .etape:hover { background: var(--plaque); box-shadow: inset 0 0 0 1px var(--c-trait-fort); }
  .etape.saute .quoi b { color: var(--c-texte-doux); font-weight: 500; }
  .etape.choisie { background: linear-gradient(180deg, rgba(var(--rvb-accent), 0.16), rgba(var(--rvb-accent), 0.07)); box-shadow: inset 0 0 0 1.5px var(--c-accent); }
  .quoi { min-width: 0; display: flex; flex-direction: column; gap: 3px; }
  .quoi b { font-size: var(--t-titre); font-weight: 600; font-stretch: var(--etroit); color: var(--c-texte-fort); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .quoi .resume { color: var(--c-texte-doux); overflow-wrap: anywhere; }
  .rond { display: grid; place-items: center; width: 26px; height: 26px; border-radius: 50%; box-sizing: border-box; border: 2px solid var(--c-texte-doux); font-size: var(--t-mini); font-weight: 600; font-variant-numeric: tabular-nums; color: var(--c-texte-doux); }
  .rond.ok { border-color: var(--c-ok); color: var(--c-ok); }
  .rond.accent { border-color: var(--c-accent); color: var(--c-accent); }
  .rond.attention { border-color: var(--c-attention); background: var(--c-attention-fond); color: var(--c-attention); }
  .rond.danger { border-color: var(--c-danger); background: var(--c-danger); color: var(--c-sur-accent); }
  .rond.eteint { opacity: 0.45; }
  .rond.tourne { border-color: var(--c-trait-fort); border-top-color: var(--c-accent); animation: tour 800ms linear infinite; }
  @keyframes tour { to { transform: rotate(360deg); } }

  .fiche { display: flex; flex-direction: column; gap: 20px; padding: 20px var(--e-5); overflow: auto; min-height: 0; }
  .fiche > :global(*) { flex: none; }
  .fiche header { display: flex; flex-direction: column; gap: var(--e-2); padding-bottom: 16px; border-bottom: 1px solid var(--c-trait); }
  h2 { margin: 0; font-size: var(--t-ecran); font-stretch: var(--etroit); line-height: 1.1; }
  h3 { margin: 0; }
  .fiche p { margin: 0; line-height: 1.5; }
  .fiche .resume { color: var(--c-texte-fort); }
  .pastilles { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 4px; }
  .fiche section { display: flex; flex-direction: column; gap: var(--e-3); min-width: 0; }
  .gestes { display: flex; flex-wrap: wrap; gap: 10px; }
  .panneau { gap: var(--e-4); padding-top: 18px; border-top: 1px solid var(--c-trait); }

  @container (max-width: 1050px) {
    .situation { grid-template-columns: 180px minmax(0, 1fr); }
    .actions { grid-column: 1 / -1; flex-direction: row; align-items: center; justify-content: space-between; }
    .deux { display: flex; flex-direction: column; overflow: auto; }
    .deux > * { flex: none; overflow: visible; }
  }
</style>
