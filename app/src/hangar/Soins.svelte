<script lang="ts">
  // Les stylos médicaux : quel stylo pour quel symptôme, et le compteur du taux de drogue dans le sang (BDL)
  // pour ne pas tomber en surdose. Tout se compte ici, à la main : la télémétrie ne donne ni les blessures ni le BDL.
  import { Tuile, formatNombre } from '@copilote/ui';
  import { PALIERS_FR, attente, bdlApres, palier, pourSymptome, resteAvantSurdose, soulage, symptomes, type PaquetSoins } from '@copilote/equipement';
  import Prix from '../composants/Prix.svelte';
  import Achat from '../composants/Achat.svelte';
  import { ventesDe } from '../lib/ventes.svelte';

  let { paquet }: { paquet: PaquetSoins } = $props();

  let symptome = $state('');
  let prises = $state<Record<string, number>>({});
  let ouvert = $state<string | null>(null);

  const liste = $derived(symptome ? pourSymptome(paquet, symptome) : paquet.injecteurs);
  const bdl = $derived(bdlApres(paquet, prises));
  const ou = $derived(palier(paquet, bdl));
  const seuils = $derived(paquet.bdl);
  const premier = $derived(seuils?.paliers[0]?.de ?? null);
  const nbPrises = $derived(Object.values(prises).reduce((s, n) => s + n, 0));
  const duree = (s: number | null) => {
    if (s === null) return '—';
    if (s <= 0) return 'tout de suite';
    const min = Math.ceil(s / 60);
    return min >= 60 ? `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')}` : `${min} min`;
  };
  const prendre = (id: string, n: number) => { prises = { ...prises, [id]: Math.max(0, (prises[id] ?? 0) + n) }; };
  const nombre = (x: number) => formatNombre(Math.round(x));
</script>

<div class="vue">
<div class="haut">
  <Tuile etiquette="Taux de drogue dans le sang" icone="coque" ton={ou?.type === 'Overdosed' ? 'alerte' : ou ? 'attention' : 'neutre'}
    note={nbPrises ? `${nbPrises} stylo${nbPrises > 1 ? 's' : ''} compté${nbPrises > 1 ? 's' : ''}` : 'compte tes prises dans la liste'}>
    {#if seuils}
      <div class="taux">
        <span class="c-n1">{nombre(bdl)}</span><span class="c-unite">sur {nombre(seuils.surdose)} avant la surdose</span>
        <span class={['etat', { alerte: ou?.type === 'Overdosed' }]}>{ou ? PALIERS_FR[ou.type] ?? ou.type : 'Rien à signaler'}</span>
      </div>
      <div class={['c-barre', { attention: !!ou }]} style={`--p:${Math.min(100, (bdl / seuils.surdose) * 100)}`}><i></i></div>
      <dl>
        {#if premier !== null}<div><dt>Premiers effets</dt><dd>à partir de {nombre(premier)}</dd></div>{/if}
        <div><dt>Surdose</dt><dd>à {nombre(seuils.surdose)}</dd></div>
        <div><dt>Baisse toute seule</dt><dd>{(seuils.baisse_par_s * 60).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} par minute</dd></div>
        {#if premier !== null && bdl > premier}<div><dt>Retour sous {nombre(premier)}</dt><dd>{duree(attente(paquet, bdl, premier))}</dd></div>{/if}
        {#if bdl >= seuils.surdose}<div><dt>Retour sous la surdose</dt><dd>{duree(attente(paquet, bdl, seuils.surdose))}</dd></div>{/if}
      </dl>
      {#if nbPrises}<button class="petit" onclick={() => (prises = {})}>Remettre à zéro</button>{/if}
    {:else}
      <p class="c-vide">Les seuils ne sont pas dans les fiches de ce patch.</p>
    {/if}
  </Tuile>
  <Tuile etiquette="J'ai quoi ?" icone="journal" note="choisis un symptôme">
    <div class="symptomes">
      <button class={['petit', { actif: symptome === '' }]} onclick={() => (symptome = '')}>Tous les stylos</button>
      {#each symptomes(paquet) as s (s)}
        <button class={['petit', { actif: symptome === s }]} onclick={() => (symptome = symptome === s ? '' : s)}>{s}</button>
      {/each}
    </div>
  </Tuile>
</div>

<div class="tableau">
<Tuile etiquette="Stylos" icone="coque" note={symptome ? `${liste.length} pour « ${symptome} », le plus léger pour le sang d'abord` : `${liste.length} stylos`} nue>
  <div class="defile c-defile-bas">
    <table class="c-tableau">
      <thead><tr><th>Stylo</th><th>Soulage</th><th class="nombre">Taux ajouté</th><th class="nombre">Encore possible</th><th class="nombre">Pris</th><th class="nombre">Prix</th><th></th></tr></thead>
      <tbody>
        {#each liste as i (i.id)}
          {const reste = $derived(resteAvantSurdose(paquet, bdl, i))}
          <tr>
            <td><span class="nom">{i.nom_fr ?? i.nom}</span>{#if i.nom_fr && i.nom_fr !== i.nom}<span class="c-legende">{i.nom}</span>{/if}</td>
            <td>{soulage(i).join(', ') || '—'}</td>
            <td class="nombre fort">{i.bdl > 0 ? `+${nombre(i.bdl)}` : '0'}</td>
            <td class={['nombre', { alerte: reste === 0 }]}>{reste === null ? 'sans limite' : reste === 0 ? 'aucun' : `${reste}`}</td>
            <td class="nombre compte">
              <button class="petit" aria-label={`Retirer un ${i.nom}`} disabled={!(prises[i.id] > 0)} onclick={() => prendre(i.id, -1)}>−</button>
              <span>{prises[i.id] ?? 0}</span>
              <button class="petit" aria-label={`Compter un ${i.nom}`} onclick={() => prendre(i.id, 1)}>+</button>
            </td>
            <td class="nombre"><Prix article={{ classe: i.id }} ouvert={ouvert === i.id} onclick={() => (ouvert = ouvert === i.id ? null : i.id)} /></td>
            <td><button class="petit" onclick={() => (ouvert = ouvert === i.id ? null : i.id)}>{ouvert === i.id ? 'Fermer' : 'Détail'}</button></td>
          </tr>
          {#if ouvert === i.id}
            <tr class="detail"><td colspan="7">
              <Achat ventes={ventesDe({ classe: i.id })} court={4} />
              <p>{i.description_fr ?? i.description ?? 'Pas de texte dans le jeu.'}</p>
              <p class="c-legende">
                {#if i.soin > 0}Rend {nombre(i.soin)} points de vie d'après la fiche. {/if}
                {#if i.repit_radiation_s}Bloque la montée des radiations pendant {duree(i.repit_radiation_s)}. {/if}
                {#each i.effets.filter((e) => e.duree_s && e.type === 'Atrophic') as e (e.type)}Effet secondaire noté dans la fiche pendant {duree(e.duree_s ?? null)}. {/each}
                Fiche : {i.fiche.split('/').pop()}
              </p>
            </td></tr>
          {/if}
        {:else}
          <tr><td colspan="7" class="c-vide">Aucun stylo pour ce symptôme.</td></tr>
        {/each}
      </tbody>
    </table>
  </div>
</Tuile>
</div>
<p class="c-legende note">Valeurs des fiches du jeu {paquet.meta.version_jeu}, pas encore comparées au jeu. Le Copilote ne voit pas ton état : c'est toi qui comptes tes prises, et le compteur ne baisse pas tout seul. « Soulage » traduit les effets que la fiche de chaque stylo retire ; un stylo masque un symptôme, seul un lit médical soigne la blessure. « Encore possible » s'arrête juste avant le seuil de surdose.</p>
</div>

<style>
  .vue { height: 100%; display: flex; flex-direction: column; }
  .haut { flex: none; display: grid; grid-template-columns: minmax(320px, 1fr) minmax(0, 2fr); gap: var(--e-3); margin-bottom: var(--e-4); }
  .taux { display: flex; align-items: baseline; gap: 10px; flex-wrap: wrap; margin-bottom: 10px; }
  .etat { margin-left: auto; color: var(--c-texte-fort); font-weight: 600; }
  .alerte { color: var(--c-alerte); }
  dl { margin: 14px 0 10px; display: grid; gap: 6px; }
  dl div { display: flex; justify-content: space-between; gap: 12px; }
  dt { color: var(--c-texte-doux, inherit); opacity: 0.75; }
  dd { margin: 0; color: var(--c-texte-fort); font-variant-numeric: tabular-nums; }
  .symptomes { display: flex; flex-wrap: wrap; gap: 8px; }
  .symptomes button.actif { border-color: var(--c-accent); color: var(--c-texte-fort); }
  .tableau { flex: 0 1 auto; min-height: 240px; display: flex; }
  .tableau > :global(.tuile) { flex: 1; }
  .defile { min-height: 0; overflow: auto; }
  table { width: 100%; }
  thead th { position: sticky; top: 0; background: var(--c-fond-haut); z-index: 1; }
  .nombre { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .fort, .nom { color: var(--c-texte-fort); font-weight: 600; }
  td:first-child { white-space: nowrap; }
  tr.detail td:first-child { white-space: normal; }
  td .c-legende { margin-left: 8px; }
  .compte span { display: inline-block; min-width: 28px; text-align: center; color: var(--c-texte-fort); font-weight: 600; }
  tr.detail td { background: var(--c-voile); }
  tr.detail p { margin: 4px 0; max-width: 1100px; white-space: normal; }
  .note { flex: none; margin: var(--e-3) 0 0; max-width: 1500px; }
  @container (max-width: 900px) { .haut { grid-template-columns: 1fr; } }
</style>
