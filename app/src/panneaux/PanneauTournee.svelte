<script lang="ts">
  // La tournée de transport en une tuile : le prochain arrêt, quoi y faire, ce qu'il reste.
  import { onMount } from 'svelte';
  import { Tuile, formatDistance } from '@copilote/ui';
  import { planifier, type Arret } from '@copilote/session';
  import { etat } from '../lib/etat.svelte';
  import { carnet, enregistrerCarnet } from '../lib/session.svelte';
  import { chargerLieux, distanceLieux } from '../lib/lieux.svelte';

  onMount(() => { chargerLieux(); });

  const ici = $derived(etat.lieu?.chemin[etat.lieu.chemin.length - 1] ?? null);
  const tournee = $derived(planifier(carnet.contrats, { depart: ici, capacite: carnet.capacite, distance: distanceLieux }));
  const prochain = $derived(tournee.arrets[0] ?? null);
  const scu = (n: number) => String(Math.round(n * 100) / 100).replace('.', ',');
  const lots = (l: { scu: number; marchandise: string }[]) => l.map((x) => `${scu(x.scu)} SCU ${x.marchandise || 'de marchandise'}`).join(', ');

  function arretFait(a: Arret) {
    const trouver = (r: { contrat: string; lot: string }) => carnet.contrats.find((c) => c.id === r.contrat)?.lots.find((l) => l.id === r.lot);
    for (const r of a.livrer) { const l = trouver(r); if (l) { l.charge = true; l.livre = true; } }
    for (const r of a.charger) { const l = trouver(r); if (l) l.charge = true; }
    enregistrerCarnet();
  }
</script>

<div class="cadre">
<Tuile etiquette="Tournée" icone="carte" ton={prochain ? 'voix' : 'neutre'} note={tournee.arrets.length > 1 ? `encore ${tournee.arrets.length} arrêts` : null}>
  {#if prochain}
    <div class="lieu">
      <span class="c-mot">{ici === prochain.lieu ? 'Tu y es' : 'Prochain arrêt'}</span>
      <strong>{prochain.lieu}</strong>
    </div>
    {#if prochain.livrer.length}<div class="quoi"><span class="c-mot c-ton-ok">Livrer</span><span>{lots(prochain.livrer)}</span></div>{/if}
    {#if prochain.charger.length}<div class="quoi"><span class="c-mot c-ton-accent">Charger</span><span>{lots(prochain.charger)}</span></div>{/if}
    <div class="pied">
      <span class="c-legende">En repartant : {scu(prochain.scuApres)} SCU à bord{carnet.capacite ? ` sur ${carnet.capacite}` : ''}</span>
      <button type="button" class="petit" onclick={() => arretFait(prochain)}>Arrêt fait</button>
    </div>
    {#if tournee.arrets.length > 1}
      <ol class="suite" aria-label="Arrêts suivants">
        {#each tournee.arrets.slice(1, 9) as a, i (i)}
          <li><span class="rang">{i + 2}</span><b>{a.lieu}</b>
            <span class="c-legende">{[a.livrer.length ? `livrer ${lots(a.livrer)}` : '', a.charger.length ? `charger ${lots(a.charger)}` : ''].filter(Boolean).join(' · ')}</span>
            {#if a.km}<span class="c-legende km">{formatDistance(a.km * 1000)}</span>{/if}</li>
        {/each}
      </ol>
      <span class="c-legende court">Ensuite : {tournee.arrets.slice(1, 4).map((a) => a.lieu).join(' › ')}{tournee.arrets.length > 4 ? ' …' : ''}</span>
    {/if}
  {:else}
    <span class="c-vide">{carnet.contrats.length ? 'Tout est livré.' : 'Aucune livraison en cours. Saisis tes contrats de transport dans l\'écran Session, vue Tournée.'}</span>
  {/if}
</Tuile>
</div>

<style>
  .lieu { display: flex; flex-direction: column; gap: 2px; }
  .lieu strong { color: var(--c-texte-fort); font-size: var(--t-fort); font-weight: 600; line-height: 1.15; }
  .quoi { display: grid; grid-template-columns: 68px 1fr; gap: var(--e-2); align-items: baseline; }
  .pied { display: flex; align-items: center; justify-content: space-between; gap: var(--e-3); }
  .cadre { container-type: inline-size; display: grid; }
  .suite { display: none; list-style: none; margin: var(--e-2) 0 0; padding: 0; border-top: 1px solid var(--c-trait); }
  .suite li { display: grid; grid-template-columns: 24px auto 1fr auto; gap: var(--e-3); align-items: baseline; padding: 10px 0; border-bottom: 1px solid var(--c-trait); }
  .suite b { color: var(--c-texte-fort); font-weight: 600; }
  .rang { color: var(--c-accent-texte); font-weight: 600; font-variant-numeric: tabular-nums; }
  .km { white-space: nowrap; }
  @container (min-width: 560px) { .suite { display: block; } .court { display: none; } }
</style>
