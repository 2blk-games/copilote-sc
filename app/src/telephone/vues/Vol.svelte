<script lang="ts">
  // Aux commandes : la coque et ses boucliers, la vitesse (ou le saut en cours),
  // les réserves, et les touches toujours à la même place.
  import { formatChrono, formatDistance, formatNombre } from '@copilote/ui';
  import { basculesTelephone } from '../bascules';
  import { commande, proposee, RACCOURCIS, suivreActions } from '../../lib/commande.svelte';
  import { etat } from '../../lib/etat.svelte';
  import { liaison } from '../liaison.svelte';
  import { vehiculeMuet } from '../../lib/vehicule-sol';
  import AuVolant from '../AuVolant.svelte';
  import Coque from '../Coque.svelte';
  import Touche from '../Touche.svelte';

  $effect(suivreActions);

  const v = $derived(etat.vaisseau);
  const vol = $derived(etat.vol);
  const pc = (x: number) => Math.round(Math.min(1, Math.max(0, x)) * 100);
  const q = $derived(etat.quantum);
  const saut = $derived(q?.etat === 'voyage' || q?.etat === 'alignement');
  const enKm = $derived((vol?.vitesseMs ?? 0) >= 10_000);
  const MODES = { nav: 'NAV', scm: 'SCM', furtif: 'Furtif' } as const;
  // Loin de tout sol, le jeu envoie 0 au radar et aucune altitude : il n'y a rien dessous.
  const sansSol = $derived(!!vol && vol.altitudeRadarM === 0 && vol.altitudeM == null && !vol.atterri);
  const reserves = $derived(
    vol
      ? [
          { nom: 'Boost', part: vol.boostReserves, bas: vol.boostCritique ? 1 : 0.3 },
          { nom: 'Hydrogène', part: vol.hydrogene, bas: 0.2 },
          ...(vol.quantumCarburant != null ? [{ nom: 'Quantique', part: vol.quantumCarburant, bas: 0.2 }] : []),
        ]
      : [],
  );
  const leurres = (genre: 'leurre' | 'brouillage') => {
    const l = etat.armes?.leurres.find((x) => x.genre === genre);
    return l ? `Reste ${l.quantite}` : null;
  };
</script>

<div class="t-vue vol">
  {#if vehiculeMuet(etat)}
    <AuVolant />
  {:else}
    <Coque />

    <section class="t-bloc marche">
      {#if saut && q}
        <div>
          <h2 class="t-titre">{q.etat === 'voyage' ? 'Saut vers' : 'Alignement sur'}</h2>
          <p class="t-grand destination">{q.destination ?? 'Destination inconnue'}</p>
        </div>
        <div>
          <p class="t-geant">{q.etaS != null ? formatChrono(q.etaS) : '—'}</p>
          <p class="legende">{q.distanceM != null ? formatDistance(q.distanceM) : ''}</p>
        </div>
      {:else if vol}
        <div>
          <h2 class="t-titre">Vitesse{#if v?.modeMaitre}<em>{MODES[v.modeMaitre]}</em>{/if}</h2>
          <p class="t-geant">{formatNombre(enKm ? vol.vitesseMs / 1000 : vol.vitesseMs)}<span class="t-unite">{enKm ? 'km/s' : 'm/s'}</span></p>
        </div>
        <p class="legende">{#if vol.atterri}Posé{:else if sansSol}Aucun sol dessous{:else}Sol à <b>{formatDistance(vol.altitudeRadarM)}</b>{/if}</p>
      {:else}
        <p class="legende">Les instruments s'affichent quand tu prends les commandes.</p>
      {/if}
      <div class="reserves">
        {#each reserves as r (r.nom)}
          <div class={['reserve', { bas: r.part < r.bas }]}>
            <span>{r.nom}</span><b>{pc(r.part)} %</b>
            <div class={['c-barre', r.part < r.bas ? 'danger' : '']} role="meter" aria-label={r.nom} aria-valuemin="0" aria-valuemax="100" aria-valuenow={pc(r.part)} style:--p={pc(r.part)}><i></i></div>
          </div>
        {/each}
      </div>
    </section>
  {/if}

  <section class="touches" aria-label="Commandes du vaisseau">
    {#if !liaison.actions || !etat.actionsDisponibles}
      <p class="avis">{liaison.actions ? 'Le jeu n\'accepte pas d\'actions pour l\'instant : active « Game Telemetry Actions » dans ses options.' : 'Les actions depuis le téléphone sont coupées sur le PC.'}</p>
    {/if}
    {#each basculesTelephone(etat) as b (b.id)}
      <Touche nom={b.nom} icone={b.icone} action={b.action} allume={b.allume} alerte={b.alerte} mot={b.allume == null ? null : b.mot} />
    {/each}
    <Touche nom="NAV / SCM" icone="vitesse" action={RACCOURCIS.commandes.mode} mot={v?.modeMaitre ? MODES[v.modeMaitre] : null} suivi={!!v?.modeMaitre} />
    <!-- Ni proposé par le jeu, ni compté : la touche n'apprendrait rien, sa place va aux autres. -->
    {#if proposee(RACCOURCIS.defense.leurre) || leurres('leurre')}<Touche nom="Leurre" icone="leurre" action={RACCOURCIS.defense.leurre} mot={leurres('leurre')} alerte={etat.alarmes?.misl === 'majeur' && commande.deverrouille} />{/if}
    {#if proposee(RACCOURCIS.defense.brouillage) || leurres('brouillage')}<Touche nom="Brouillage" icone="brouilleur" action={RACCOURCIS.defense.brouillage} mot={leurres('brouillage')} />{/if}
  </section>
</div>

<style>
  .vol { grid-template: minmax(0, 0.95fr) auto / minmax(0, 1fr) minmax(0, 1fr); }
  .touches { grid-column: 1 / -1; display: grid; grid-template-columns: 1fr 1fr; grid-auto-rows: minmax(3.4rem, 1fr); gap: 8px; min-height: 0; }
  .avis { grid-column: 1 / -1; margin: 0; align-self: center; font-size: var(--t-mini); color: var(--c-attention-texte); }
  p { margin: 0; }

  .marche { display: flex; flex-direction: column; justify-content: space-between; gap: 0.5rem; overflow: hidden; }
  em { margin-left: 0.7rem; font-style: normal; color: var(--c-accent); }
  .marche .t-geant { margin-top: 0.3rem; font-size: 3.9rem; }
  .destination { margin-top: 0.3rem; white-space: normal; font-size: 1.7rem; }
  .legende { font-size: 1.05rem; color: var(--c-texte-doux); }
  .legende b { color: var(--c-texte-fort); font-variant-numeric: tabular-nums; }
  .reserves { display: grid; gap: 0.65rem; }
  .reserve { display: grid; grid-template-columns: 1fr auto; gap: 0.35rem 0.5rem; font-size: 1rem; }
  .reserve b { color: var(--c-texte-fort); font-variant-numeric: tabular-nums; }
  .reserve.bas b { color: var(--c-danger); }
  .reserve .c-barre { grid-column: 1 / -1; }

  @media (orientation: landscape) and (max-height: 345px) { .marche { gap: 0.2rem; padding-block: 0.4rem; } .marche .t-geant { font-size: 3.2rem; } .reserves { gap: 0.4rem; } .destination { font-size: 1.4rem; } }
  @media (orientation: landscape) {
    .vol { grid-template: minmax(0, 1fr) / minmax(0, 1fr) minmax(0, 0.9fr) minmax(0, 1.6fr); }
    .touches { grid-column: auto; grid-auto-rows: minmax(0, 1fr); gap: 6px; }
    .touches :global(.touche) { min-height: 0; }
  }
</style>
