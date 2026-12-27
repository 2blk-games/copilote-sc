<script lang="ts">
  // Hangars exécutifs de Pyro : ouverts ou fermés, les lampes attendues en ce moment, les prochaines
  // ouvertures, l'alerte, et le recalage en un geste sur ce que le joueur voit aux lampes.
  // `compact` : la version du tableau de bord, sans les réglages.
  import { onMount } from 'svelte';
  import { Onglets, Pastille, Tuile, formatDuree, formatJour } from '@copilote/ui';
  import { etatsVisibles, type LampesVues, type PhaseHangar } from '@copilote/session';
  import { demanderFiche } from '../lib/demande.svelte';
  import { horloge } from '../lib/etat.svelte';
  import {
    alertePour, ancre, AVANCES, basculerAlerte, calerSurLampes, cycle, enregistrerHangars, etatDesHangars, hangars, lireVersionInstallee, oublierCalage, paquetHangars, perime, prochaines,
  } from '../lib/hangars.svelte';
  import { aller } from '../lib/navigation.svelte';

  let { compact = false }: { compact?: boolean } = $props();
  onMount(lireVersionInstallee);

  const e = $derived(etatDesHangars());
  const a = $derived(ancre());
  const MOTS: Record<PhaseHangar, string> = { ouvert: 'Ouverts', ferme: 'Fermés', eteint: 'Éteints' };
  const heure = (ms: number) => new Date(ms).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  const jour = (ms: number) => (new Date(ms).toDateString() === new Date(horloge.maintenant).toDateString() ? '' : new Date(ms).toLocaleDateString('fr-FR', { weekday: 'long' }));
  const reste = $derived(formatDuree(Math.max(0, ((e.phase === 'ouvert' ? e.fermeture : e.ouverture) - horloge.maintenant) / 1000)));
  const attendues = $derived.by(() => {
    const v = e.lampes.filter((l) => l === 'verte').length, r = e.lampes.filter((l) => l === 'rouge').length;
    return v === cycle.lampes ? 'toutes vertes' : r === cycle.lampes ? 'toutes rouges' : !v && !r ? 'toutes éteintes' : `${v} verte${v > 1 ? 's' : ''}, ${r ? `${r} rouge${r > 1 ? 's' : ''}` : `${cycle.lampes - v} éteinte${cycle.lampes - v > 1 ? 's' : ''}`}`;
  });

  let calage = $state(false);
  let vue = $state<LampesVues | null>(null);
  let resultat = $state('');
  const visibles = etatsVisibles(cycle.lampes);
  const cases = (v: LampesVues) => Array.from({ length: cycle.lampes }, (_, i) => (i < v.vertes ? 'verte' : v.autres === 'rouges' ? 'rouge' : 'eteinte'));
  const nomVues = (v: LampesVues) => (v.vertes === cycle.lampes ? 'Toutes vertes' : !v.vertes ? (v.autres === 'rouges' ? 'Toutes rouges' : 'Toutes éteintes') : `${v.vertes} verte${v.vertes > 1 ? 's' : ''}, le reste ${v.autres === 'rouges' ? 'rouge' : 'éteint'}`);
  const minutes = (ms: number) => Math.round(Math.abs(ms) / 60_000);
  function caler(vientDeChanger: boolean) {
    if (!vue) return;
    const r = calerSurLampes($state.snapshot(vue), vientDeChanger), d = minutes(r.decalage);
    resultat = `${d ? `Calé : ${d} min de ${r.decalage > 0 ? 'retard' : 'avance'} sur ce qui était prévu` : 'Calé : les lampes confirment le compte à rebours'}${r.marge ? `, à ${minutes(r.marge)} min près` : ''}.`;
    calage = false;
    vue = null;
  }
  function voirCarte() {
    demanderFiche('carte', `lieu:${paquetHangars.lieu}`);
    aller('carte');
  }
</script>

{#snippet lampes(l: string[])}<span class="lampes" aria-hidden="true">{#each l as x, i (i)}<i class={x}></i>{/each}</span>{/snippet}

<Tuile etiquette="Hangars exécutifs de Pyro" icone="portes">
  {#snippet outils()}
    <Pastille ton={a.origine === 'joueur' ? 'ok' : 'attention'}>{a.origine === 'joueur' ? `Calé par toi ${jour(a.le) ? `${jour(a.le)} ` : ''}à ${heure(a.le)}` : 'Estimé'}</Pastille>
    {#if !compact}<button type="button" class="petit" onclick={() => { hangars.replie = !hangars.replie; enregistrerHangars(); }} aria-expanded={!hangars.replie}>{hangars.replie ? 'Déplier' : 'Replier'}</button>{/if}
  {/snippet}
  <div class={['corps', { compact, replie: hangars.replie && !compact }]}>
    <div class="maintenant">
      <span class={['mot', e.phase]}>{MOTS[e.phase]}</span>
      <span class="c-n2">{reste}</span>
      <span class="c-legende">{e.phase === 'ouvert' ? `ferment à ${heure(e.fermeture)}` : `ouvrent ${jour(e.ouverture)} à ${heure(e.ouverture)}`}{a.marge ? `, à ${minutes(a.marge)} min près` : ''}</span>
      <div class={['c-barre', e.phase === 'ouvert' ? 'ok' : 'neutre']} style:--p={e.part * 100}><i></i></div>
      <div class="attendues">{@render lampes(e.lampes)}<span>Lampes attendues : {attendues}</span></div>
    </div>

    {#if !compact && !hangars.replie}
      <div class="suite">
        <h3 class="c-mot">Prochaines ouvertures</h3>
        <ul>
          {#each prochaines(5).filter((o) => o.debut > horloge.maintenant).slice(0, 4) as o (o.debut)}
            <li>
              <span><b>{heure(o.debut)}</b> à {heure(o.fin)}{#if jour(o.debut)}<span class="c-legende jour">{jour(o.debut)}</span>{/if}</span>
              <button type="button" class={['petit', { actif: !!alertePour(o.debut) }]} aria-pressed={!!alertePour(o.debut)} onclick={() => basculerAlerte(o.debut)}>{alertePour(o.debut) ? 'Alerte posée' : 'Me prévenir'}</button>
            </li>
          {/each}
        </ul>
        <div class="avance"><span class="c-legende">Prévenir avant</span><Onglets nom="Avance de l'alerte" choix={AVANCES.map((n) => ({ id: String(n), nom: `${n} min` }))} actif={String(hangars.avance)} onchoisir={(id: string) => { hangars.avance = Number(id); enregistrerHangars(); }} /></div>
        <label class="suivre"><input type="checkbox" bind:checked={hangars.suivre} onchange={enregistrerHangars} /> Me prévenir à chaque ouverture tant que je suis à Pyro</label>
      </div>

      <div class="caler">
        <h3 class="c-mot">Tu es devant ? Cale le compte à rebours</h3>
        {#if !calage}
          <p>{resultat || (perime() ? "Le jeu a été mis à jour depuis ton dernier calage : l'app est revenue à l'estimation." : 'Regarde les cinq lampes et dis ce que tu vois : le compte à rebours se corrige tout seul.')}</p>
          <div class="gestes">
            <button type="button" class="second" onclick={() => { calage = true; resultat = ''; }}>Dire ce que je vois</button>
            <button type="button" class="petit" onclick={voirCarte}>Voir sur la Carte</button>
            {#if a.origine === 'joueur'}<button type="button" class="petit" onclick={() => { oublierCalage(); resultat = ''; }}>Revenir à l'estimation</button>{/if}
          </div>
        {:else}
          <div class="choix" role="group" aria-label="Ce que montrent les lampes">
            {#each visibles as v (`${v.vertes}${v.autres}`)}
              <button type="button" class={{ actif: vue === v || (vue?.vertes === v.vertes && vue?.autres === v.autres) }} title={nomVues(v)} aria-label={nomVues(v)} onclick={() => (vue = v)}>{@render lampes(cases(v))}</button>
            {/each}
          </div>
          <p>{vue ? `${nomVues(vue)}. Une lampe vient-elle de changer sous tes yeux ?` : 'Choisis la rangée qui ressemble à ce que tu vois.'}</p>
          <div class="gestes">
            <button type="button" class="second" disabled={!vue} onclick={() => caler(true)}>Oui, à l'instant</button>
            <button type="button" disabled={!vue} onclick={() => caler(false)}>Non, je ne sais pas</button>
            <button type="button" class="petit" onclick={() => { calage = false; vue = null; }}>Annuler</button>
          </div>
        {/if}
      </div>
      <p class="c-legende source">
        Cycle relevé par des joueurs : {minutes(cycle.ferme)} min fermé, {minutes(cycle.ouvert)} min ouvert, {minutes(cycle.eteint)} min éteint. Ouverture de référence du {formatJour(paquetHangars.ancre.ouverture)}, avant le dernier correctif du jeu : tant que tu n'as pas calé, c'est une estimation.
      </p>
    {/if}
  </div>
</Tuile>

<style>
  .corps { display: grid; grid-template-columns: minmax(240px, 1fr) minmax(280px, 1.1fr) minmax(320px, 1.4fr); gap: var(--e-4) var(--e-5); align-items: start; }
  .corps.compact, .corps.replie { grid-template-columns: 1fr; }
  .maintenant { display: grid; grid-template-columns: auto 1fr; gap: 6px var(--e-3); align-items: baseline; }
  .maintenant .c-legende, .maintenant .c-barre, .attendues { grid-column: 1 / -1; }
  .mot { font-size: var(--t-fort); font-weight: 600; font-stretch: var(--etroit); color: var(--c-texte); }
  .mot.ouvert { color: var(--c-ok); }
  .maintenant .c-n2 { justify-self: end; }
  .attendues { display: flex; align-items: center; gap: var(--e-3); margin-top: var(--e-2); font-size: var(--t-petit); }
  .lampes { display: inline-flex; gap: 6px; }
  .lampes i { width: 13px; height: 13px; border-radius: 50%; box-shadow: inset 0 0 0 1px var(--c-trait-fort); }
  .lampes .verte { background: var(--c-ok); box-shadow: 0 0 8px rgba(111, 227, 176, 0.5); }
  .lampes .rouge { background: var(--c-danger); box-shadow: none; }
  h3 { margin: 0; }
  .suite, .caler { display: flex; flex-direction: column; gap: var(--e-3); min-width: 0; }
  .caler p { margin: 0; line-height: 1.45; }
  ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
  li { display: flex; align-items: center; justify-content: space-between; gap: var(--e-3); font-size: var(--t-petit); font-variant-numeric: tabular-nums; }
  .jour { margin-left: 8px; }
  li b { color: var(--c-texte-fort); font-weight: 600; }
  .avance { display: flex; align-items: center; gap: var(--e-3); flex-wrap: wrap; }
  .suivre { display: flex; align-items: center; gap: var(--e-3); font-size: var(--t-petit); cursor: pointer; }
  .gestes { display: flex; flex-wrap: wrap; align-items: center; gap: var(--e-2); }
  .choix { display: grid; grid-template-columns: repeat(auto-fill, minmax(118px, 1fr)); gap: var(--e-2); }
  .choix button { min-height: 36px; padding: 0 8px; }
  .source { grid-column: 1 / -1; margin: 0; padding-top: var(--e-3); border-top: 1px solid var(--c-trait); line-height: 1.45; }
  @container (max-width: 1100px) { .corps { grid-template-columns: 1fr 1fr; } .caler { grid-column: 1 / -1; } }
  @container (max-width: 700px) { .corps { grid-template-columns: 1fr; } }
</style>
