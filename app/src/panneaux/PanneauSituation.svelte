<script lang="ts">
  // Le cadran de l'écran Général : où tu es, en grand. L'arc du tour suit l'avancement de la mission suivie.
  import { Cadran, Pastille, type ArcCadran } from '@copilote/ui';
  import { etat } from '../lib/etat.svelte';

  const lieu = $derived(etat.lieu);
  const nom = $derived(lieu?.chemin.at(-1) ?? null);
  const parents = $derived(lieu ? lieu.chemin.slice(0, -1).reverse().join(', ') : '');
  const m = $derived(etat.mission);
  const arcs = $derived<ArcCadran[]>(
    m && m.total > 0 ? [{ de: -140, a: 140, part: m.faits / m.total, ton: 'info', nom: 'Avancement de la mission' }] : [],
  );
</script>

<Cadran nom="Où tu es" {arcs} cle={nom ?? ''}>
  {#if lieu && nom}
    <span class="legende">Tu es ici</span>
    <span class={{ nom: true, long: nom.length > 12, 'tres-long': nom.length > 20 }}>{nom}</span>
    {#if parents}<span class="parents">{parents}</span>{/if}
    <div class="pastilles">
      {#if lieu.juridiction}<Pastille>Juridiction {lieu.juridiction}</Pastille>{/if}
      {#if lieu.armistice}<Pastille ton="ok">Armistice</Pastille>{/if}
      {#if lieu.crimeStat > 0}<Pastille ton="danger">CrimeStat {lieu.crimeStat}</Pastille>{/if}
    </div>
    {#if m && m.total > 0}<span class="mission">Mission : étape {Math.min(m.faits + 1, m.total)} sur {m.total}</span>{/if}
  {:else}
    <span class="nom long">Lieu inconnu</span>
    <span class="parents">Il s'affiche dès que le jeu tourne et que le journal du jeu est lu.</span>
  {/if}
</Cadran>

<style>
  .legende { color: var(--c-texte-doux); font-size: var(--t-petit); }
  .nom { font-family: var(--police-titre); font-stretch: var(--etroit); font-weight: 700; font-size: 15cqi; line-height: 0.92; letter-spacing: -0.015em; color: var(--c-texte-fort); max-width: 92%; overflow-wrap: anywhere; }
  .nom.long { font-size: 10.5cqi; }
  .nom.tres-long { font-size: 7.5cqi; }
  .parents { color: var(--c-texte-doux); font-size: max(1rem, 3.4cqi); max-width: 70%; }
  .pastilles { display: flex; flex-wrap: wrap; justify-content: center; gap: var(--e-2); margin-top: var(--e-3); max-width: 80%; }
  .mission { margin-top: var(--e-3); color: var(--c-info-texte); font-size: var(--t-petit); }
</style>
