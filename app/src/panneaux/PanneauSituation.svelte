<script lang="ts">
  // Le bandeau de l'écran Général : où tu es, en grand, puis ce que tu fais en trois faits
  // (ta place, la mission suivie, le gain de la session). Tout vient de l'état en direct.
  import { Icone, Pastille, formatEcart } from '@copilote/ui';
  import { etat } from '../lib/etat.svelte';
  import { auVolant } from '../lib/vehicule-sol';

  const lieu = $derived(etat.lieu);
  const nom = $derived(lieu?.chemin.at(-1) ?? null);
  const parents = $derived(lieu ? lieu.chemin.slice(0, -1).reverse().join(', ') : '');
  const m = $derived(etat.mission);
  const PLACES = { pied: 'À pied', eva: 'Dans le vide', pilote: 'Aux commandes', tourelle: 'En tourelle', equipage: "Poste d'équipage", assis: 'Passager' } as const;
  const gain = $derived(etat.solde?.debutSession != null ? etat.solde.aUEC - etat.solde.debutSession : null);
</script>

<section class="situation" aria-label="Où tu es">
  <div class="lieu">
    <span class="c-mot"><Icone nom="lieu" taille={14} />Tu es ici</span>
    {#if lieu && nom}
      <strong class={{ long: nom.length > 22 }}>{nom}</strong>
      <div class="suite">
        {#if parents}<span class="parents">{parents}</span>{/if}
        {#if lieu.juridiction}<Pastille>Juridiction {lieu.juridiction}</Pastille>{/if}
        {#if lieu.armistice}<Pastille ton="ok">Armistice</Pastille>{/if}
        {#if lieu.crimeStat > 0}<Pastille ton="danger">CrimeStat {lieu.crimeStat}</Pastille>{/if}
      </div>
    {:else}
      <strong>Lieu inconnu</strong>
      <div class="suite"><span class="parents">Il s'affiche dès que le jeu tourne et que son journal est lu.</span></div>
    {/if}
  </div>
  <dl>
    <div>
      <dt>Ta place</dt>
      <dd>{auVolant(etat) ? 'Au volant' : etat.contexte ? PLACES[etat.contexte] : 'Non transmise'}</dd>
      <dd class="detail">{etat.vaisseau?.nom ?? etat.vehiculeSol?.nom ?? (etat.contexte ? 'Sans vaisseau' : 'Le jeu ne tourne pas')}</dd>
    </div>
    <div>
      <dt>Mission suivie</dt>
      {#if m && m.total > 0}
        <dd>Étape {Math.min(m.faits + 1, m.total)} sur {m.total}</dd>
        <dd class="detail"><span class="c-barre" style:--p={Math.round((m.faits / m.total) * 100)}><i></i></span></dd>
      {:else}
        <dd>{m ? 'En cours' : 'Aucune'}</dd>
        <dd class="detail">{m ? m.titre : 'Suis-en une dans le mobiGlas'}</dd>
      {/if}
    </div>
    <div>
      <dt>Cette session</dt>
      {#if gain != null}
        <dd class={{ 'c-ton-ok': gain > 0, 'c-ton-attention': gain < 0 }}>{formatEcart(gain)}</dd>
        <dd class="detail">aUEC depuis ton arrivée</dd>
      {:else}
        <dd>Non transmis</dd>
        <dd class="detail">Le solde vient de la télémétrie</dd>
      {/if}
    </div>
  </dl>
</section>

<style>
  .situation { display: flex; align-items: stretch; justify-content: space-between; gap: var(--e-5); padding: 16px 20px 18px; border: 1px solid var(--c-trait); border-left: 3px solid var(--c-accent); border-radius: var(--r-grand); background: linear-gradient(90deg, rgba(22, 36, 62, 0.92), rgba(12, 21, 38, 0.74)); }
  .lieu { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
  .c-mot { display: inline-flex; align-items: center; gap: 7px; color: var(--c-accent-texte); }
  strong { font-size: 3.25rem; font-stretch: 84%; font-weight: 600; line-height: 1; letter-spacing: -0.01em; color: var(--c-texte-fort); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  strong.long { font-size: 2.25rem; }
  .suite { display: flex; align-items: center; flex-wrap: wrap; gap: 6px 10px; }
  .parents { margin-right: 6px; color: var(--c-texte-doux); }
  dl { flex: none; display: grid; grid-template-columns: repeat(3, minmax(170px, auto)); margin: 0; }
  dl > div { display: flex; flex-direction: column; justify-content: center; gap: 5px; padding: 0 26px; border-left: 1px solid var(--c-trait); min-width: 0; }
  dl > div:last-child { padding-right: 6px; }
  dt { font-size: var(--t-mini); font-weight: 600; letter-spacing: var(--capitales); text-transform: uppercase; color: var(--c-texte-doux); }
  dd { margin: 0; font-size: 1.5rem; font-stretch: var(--etroit); font-weight: 600; line-height: 1.1; font-variant-numeric: tabular-nums; color: var(--c-texte-fort); white-space: nowrap; }
  dd.detail { font-size: var(--t-mini); font-stretch: var(--largeur-texte); font-weight: 400; color: var(--c-texte-doux); max-width: 240px; overflow: hidden; text-overflow: ellipsis; min-height: 17px; }
  dd.detail .c-barre { display: block; margin-top: 6px; }
  @container (max-width: 900px) {
    .situation { flex-direction: column; gap: var(--e-3); }
    dl > div:first-child { padding-left: 0; border-left: 0; }
  }
  @container (max-width: 620px) {
    strong, strong.long { font-size: 2rem; white-space: normal; }
    dl { grid-template-columns: 1fr; gap: var(--e-2); }
    dl > div, dl > div:last-child { padding: var(--e-2) 0 0; border-left: 0; border-top: 1px solid var(--c-trait); }
    dd { white-space: normal; }
  }
</style>
