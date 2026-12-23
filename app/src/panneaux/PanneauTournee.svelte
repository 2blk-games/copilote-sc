<script lang="ts">
  // La tournée de transport en une tuile : le prochain arrêt, quoi y faire, ce qu'il reste.
  import { onMount } from 'svelte';
  import { Tuile } from '@copilote/ui';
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
    {#if tournee.arrets.length > 1}<span class="c-legende">Ensuite : {tournee.arrets.slice(1, 4).map((a) => a.lieu).join(' › ')}{tournee.arrets.length > 4 ? ' …' : ''}</span>{/if}
  {:else}
    <span class="c-vide">{carnet.contrats.length ? 'Tout est livré.' : 'Aucune livraison en cours. Saisis tes contrats de transport dans l\'écran Session, vue Tournée.'}</span>
  {/if}
</Tuile>

<style>
  .lieu { display: flex; flex-direction: column; gap: 2px; }
  .lieu strong { color: var(--c-texte-fort); font-size: var(--t-fort); font-weight: 600; line-height: 1.15; }
  .quoi { display: grid; grid-template-columns: 68px 1fr; gap: var(--e-2); align-items: baseline; }
  .pied { display: flex; align-items: center; justify-content: space-between; gap: var(--e-3); }
</style>
