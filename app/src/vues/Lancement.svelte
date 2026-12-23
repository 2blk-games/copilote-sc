<script lang="ts">
  // Écran Lancement : un bouton prépare tout dans l'ordre, chaque étape se déplie pour la régler.
  import { onMount } from 'svelte';
  import { Icone } from '@copilote/ui';
  import { deroule } from '../lancement/deroule.svelte';
  import { lancement } from '../lancement/etat.svelte';
  import { etapes } from '../lancement/etapes';
  import type { Statut } from '../lancement/sequence';

  let ouverte = $state<string | null>(null);
  onMount(() => { deroule.verifierTout(); });

  const TONS: Record<Statut, string> = { pret: 'ok', a_faire: 'accent', attention: 'attention', probleme: 'danger', absent: 'eteint' };
  const MOTS: Record<Statut, string> = { pret: 'Prêt', a_faire: 'À faire', attention: 'À voir', probleme: 'Bloqué', absent: 'Absent' };
  const lisibles = $derived(etapes().map((e) => ({ e, c: deroule.constats[e.id], tourne: deroule.encours.includes(e.id) })));
  const comptees = $derived(lisibles.filter((x) => x.c && x.c.statut !== 'absent'));
  const pretes = $derived(comptees.filter((x) => x.c.statut === 'pret').length);
  const phrase = $derived.by(() => {
    const enCours = lisibles.find((x) => x.tourne);
    if (enCours) return `${enCours.e.nom}…`;
    if (deroule.bilan?.arret) return `Arrêté à l'étape ${deroule.bilan.arret} : déplie-la pour la régler, puis relance.`;
    if (deroule.bilan?.reste) return `Préparé. ${deroule.bilan.reste} étape${deroule.bilan.reste > 1 ? 's' : ''} à voir.`;
    if (deroule.bilan) return 'Tout est prêt. Bon vol.';
    return comptees.length ? `${pretes} étape${pretes > 1 ? 's' : ''} prête${pretes > 1 ? 's' : ''} sur ${comptees.length}` : 'Lecture de ton installation…';
  });
  // Un arrêt ouvre l'étape en cause ; à la fin, l'essai des sticks s'ouvre pour confirmer.
  $effect(() => {
    const b = deroule.bilan;
    if (b) ouverte = b.arret ? (etapes().find((e) => e.nom === b.arret)?.id ?? null) : deroule.constats.essai?.statut === 'pret' ? 'essai' : null;
  });
</script>

<div class="ecran">
  <header>
    <div>
      <h1>Lancement</h1>
      <p role="status">{phrase}</p>
    </div>
    <button type="button" class="principal grand" disabled={deroule.tourne} onclick={() => deroule.tout()}>{lancement.reglages.lanceur ? 'Préparer et lancer' : 'Tout préparer'}</button>
  </header>

  <ol>
    {#each lisibles as { e, c, tourne } (e.id)}
      {const depliee = $derived(ouverte === e.id)}
      <li class={{ depliee }}>
        <button type="button" class="ligne" aria-expanded={depliee} onclick={() => (ouverte = depliee ? null : e.id)}>
          <span class={['rond', tourne ? 'tourne' : c ? TONS[c.statut] : 'eteint']}>{#if c?.statut === 'pret' && !tourne}<Icone nom="fait" taille={14} />{/if}</span>
          <span class="nom">{e.nom}</span>
          <span class="resume">{tourne ? 'Vérification…' : (c?.resume ?? '')}</span>
          <span class={['c-mot', c && !tourne ? `c-ton-${TONS[c.statut]}` : '']}>{c && !tourne ? MOTS[c.statut] : ''}</span>
          <svg class="chevron" viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M4 6l4 4 4-4" /></svg>
        </button>
        {#if depliee}
          <div class="corps">
            <p class="c-legende">{e.pourquoi}</p>
            {#if c?.detail}<p>{c.detail}</p>{/if}
            {#if c?.statut === 'a_faire' && e.preparer || c?.corrections?.length}
              <div class="gestes">
                {#if c?.statut === 'a_faire' && e.preparer}<button type="button" class="principal" disabled={deroule.tourne} onclick={() => deroule.une(e)}>Régler cette étape</button>{/if}
                {#each c?.corrections ?? [] as k (k.nom)}<button type="button" class={{ danger: k.danger }} disabled={deroule.tourne} onclick={() => deroule.geste(e.id, k.faire)}>{k.nom}</button>{/each}
              </div>
            {/if}
            {#if e.panneau}<e.panneau agir={(faire) => deroule.geste(e.id, faire)} />{/if}
          </div>
        {/if}
      </li>
    {/each}
  </ol>

  <footer>
    <label><input type="checkbox" bind:checked={lancement.reglages.lanceur} onchange={() => lancement.garderReglages()} /> Finir en ouvrant le lanceur RSI</label>
    <label><input type="checkbox" bind:checked={lancement.reglages.auto} onchange={() => lancement.garderReglages()} /> Tout préparer dès que j'ouvre le Copilote</label>
    <button type="button" class="lien" disabled={deroule.tourne} onclick={() => deroule.verifierTout()}>Vérifier de nouveau</button>
  </footer>
</div>

<style>
  .ecran { max-width: 1080px; margin: 0 auto; display: flex; flex-direction: column; gap: var(--e-5); }
  header { display: flex; align-items: center; justify-content: space-between; gap: var(--e-5); flex-wrap: wrap; }
  h1 { margin: 0 0 6px; }
  header p { margin: 0; color: var(--c-texte-doux); }
  .grand { min-height: 56px; padding: 0 32px; font-size: var(--t-corps); }

  ol { list-style: none; margin: 0; padding: 0; border: 1px solid var(--c-trait); border-radius: var(--r-grand); background: var(--plaque); }
  li + li { border-top: 1px solid var(--c-trait); }
  .ligne { all: unset; box-sizing: border-box; cursor: pointer; display: grid; grid-template-columns: 24px minmax(180px, 250px) 1fr auto 16px; align-items: center; gap: 16px; width: 100%; min-height: 68px; padding: 12px 22px; }
  .ligne:hover { background: var(--c-voile); }
  .ligne:focus-visible { outline: 2px solid var(--c-texte-fort); outline-offset: -2px; }
  .nom { font-weight: 600; color: var(--c-texte-fort); }
  .resume { color: var(--c-texte); font-size: var(--t-petit); min-width: 0; overflow-wrap: anywhere; }
  .chevron { color: var(--c-texte-doux); transition: transform 160ms; }
  .depliee .chevron { transform: rotate(180deg); }
  .rond { display: grid; place-items: center; width: 22px; height: 22px; border-radius: 50%; box-sizing: border-box; border: 2px solid var(--c-texte-doux); }
  .rond.ok { border-color: var(--c-ok); color: var(--c-ok); }
  .rond.accent { border-color: var(--c-accent); }
  .rond.attention { border-color: var(--c-attention); background: var(--c-attention-fond); }
  .rond.danger { border-color: var(--c-danger); background: var(--c-danger); }
  .rond.eteint { opacity: 0.45; }
  .rond.tourne { border-color: var(--c-trait-fort); border-top-color: var(--c-accent); animation: tour 800ms linear infinite; }
  @keyframes tour { to { transform: rotate(360deg); } }

  .corps { display: flex; flex-direction: column; gap: var(--e-4); padding: 4px 62px 24px; }
  .corps > p { margin: 0; line-height: 1.5; }
  .gestes { display: flex; flex-wrap: wrap; gap: 10px; }
  footer { display: flex; flex-wrap: wrap; align-items: center; gap: 12px 28px; font-size: var(--t-petit); }
  footer label { display: inline-flex; align-items: center; gap: 9px; cursor: pointer; }
  footer .lien { margin-left: auto; }
</style>
