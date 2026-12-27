<script lang="ts">
  // Le PC tel que le jeu le voit, et ce qui retient ses images par seconde.
  import { ListeDeroulante, Pastille } from '@copilote/ui';
  import type { Constat, Limite } from '@copilote/graphismes';
  import { graphismes as g } from '../lib/graphismes.svelte';
  import { nav } from '../lib/navigation.svelte';

  const m = $derived(g.vue?.materiel ?? null);
  const d = $derived(g.diagnostic);
  const nombre = (x: number, n = 0) => x.toLocaleString('fr-FR', { maximumFractionDigits: n });
  const go = (mo: number) => mo < 1000 ? `${nombre(mo)} Mo` : `${nombre(mo / 1024)} Go`;
  /** Le nom utile, sans les marques déposées ni la fréquence. */
  const court = (nom: string) => nom.replace(/\((R|TM)\)/gi, '').replace(/ CPU.*| with .*| \d+-Core.*/i, '').replace(/\s+/g, ' ').trim();
  const LIMITES: Record<Limite, string> = { memoire: 'La mémoire vidéo', vsync: 'VSync', processeur: 'Le processeur', carte: 'La carte graphique', inconnu: '' };
  const ECRANS = [{ id: 'null', nom: 'Je ne sais pas' }, { id: 'true', nom: 'Oui' }, { id: 'false', nom: 'Non' }];
  function corriger(c: Constat) { Object.assign(g.valeurs, c.correction!.valeurs); }
  const pret = (c: Constat) => Object.entries(c.correction!.valeurs).every(([id, v]) => g.valeurs[id] === v);
</script>

<section class="c-plaque pc" aria-label="Ton PC">
  {#if m}
    <dl>
      <div><dt class="c-mot">Carte graphique</dt><dd>{court(m.carte ?? 'Inconnue')}</dd><dd class="doux">{[m.vramMo && go(m.vramMo), m.pilote && `pilote ${m.pilote}`, m.vulkan ? 'Vulkan' : 'DirectX'].filter(Boolean).join(' · ')}</dd></div>
      <div><dt class="c-mot">Processeur</dt><dd>{court(m.processeur ?? 'Inconnu')}</dd><dd class="doux">{m.memoireMo ? `${go(m.memoireMo)} de mémoire` : ''}</dd></div>
      <div><dt class="c-mot">Image</dt><dd>{m.largeur && m.hauteur ? `${m.largeur} × ${m.hauteur}` : 'Inconnue'}{m.hz ? ` à ${nombre(m.hz)} Hz` : ''}</dd><dd class="doux">{m.rendu && m.rendu[0] !== m.largeur ? `calculée en ${m.rendu[0]} × ${m.rendu[1]}, puis agrandie` : ''}</dd></div>
    </dl>
  {:else}
    <p>Lance Star Citizen une fois : l'app lira ta carte graphique, ton processeur et ton écran dans son journal.</p>
  {/if}
  <div class="cadence">
    <span class="c-mot">{d.bilan ? 'Tes dernières parties' : 'Pas encore de partie mesurée'}</span>
    {#if d.bilan}
      <span class="c-n2">{nombre(d.bilan.imagesS)}<span class="c-unite">images par seconde en moyenne</span></span>
      <span class="doux">{LIMITES[d.limite] ? `${LIMITES[d.limite]} donne la cadence` : 'Aucun frein net'}, sur {nombre(d.bilan.dureeS / 60)} min de jeu</span>
    {:else}
      <span class="doux">Le jeu écrit son bilan quand tu quittes l'univers.</span>
    {/if}
  </div>
</section>

{#if m || d.constats.length || d.masques}
  <section class="c-plaque">
    <h2>À regarder</h2>
    {#if !d.constats.length}<p class="doux">Rien à signaler.</p>{/if}
    <ul>
      {#each d.constats as c (c.id)}
        <li>
          <div>
            <strong class={{ attention: c.ton === 'attention' }}>{c.titre}</strong>
            <p>{c.texte}</p>
          </div>
          <div class="gestes">
            {#if c.correction}
              {#if pret(c)}<Pastille ton="accent">Prêt à enregistrer</Pastille>
              {:else}<button type="button" onclick={() => corriger(c)}>{c.correction.nom}</button>{/if}
            {/if}
            {#if c.outil}<button type="button" class="lien" onclick={() => (nav.vues.graphismes = 'outils')}>Voir les étapes</button>{/if}
            <button type="button" class="lien" aria-label={`Ne plus dire : ${c.titre}`} onclick={() => g.garder({ masques: [...g.choix.masques, c.id] })}>Ne plus le dire</button>
          </div>
        </li>
      {/each}
    </ul>
    <div class="bas">
      <span>Ton écran suit la cadence du jeu (G-SYNC, FreeSync) ?</span>
      <div class="choix"><ListeDeroulante nom="Écran à cadence variable" choix={ECRANS} bind:value={() => String(g.choix.ecranVariable), (v) => g.garder({ ecranVariable: v === 'null' ? null : v === 'true' })} /></div>
      {#if d.masques}<button type="button" class="lien" onclick={() => g.garder({ masques: [] })}>Revoir {d.masques > 1 ? `les ${d.masques} conseils masqués` : 'le conseil masqué'}</button>{/if}
    </div>
  </section>
{/if}

<style>
  section { padding: var(--e-4) var(--e-5); }
  .pc { display: flex; gap: var(--e-5); align-items: center; flex-wrap: wrap; }
  .pc > p { flex: 1; margin: 0; }
  dl { flex: 1 1 560px; display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: var(--e-4); margin: 0; }
  dd { margin: 2px 0 0; color: var(--c-texte-fort); }
  .doux, dd.doux { color: var(--c-texte-doux); font-size: var(--t-petit); }
  .cadence { display: grid; gap: 4px; padding-left: var(--e-5); border-left: 1px solid var(--c-trait); }
  .bas { display: flex; flex-wrap: wrap; align-items: center; gap: var(--e-3); padding-top: var(--e-3); color: var(--c-texte-doux); }
  .bas .choix { flex: 0 0 190px; }
  .bas .lien { margin-left: auto; }
  h2 { font-size: var(--t-fort); margin: 0; }
  ul { list-style: none; margin: 0; padding: 0; }
  li { display: flex; align-items: center; gap: var(--e-5); padding: var(--e-3) 0; border-bottom: 1px solid var(--c-trait); }
  li:last-child { border-bottom: 0; padding-bottom: 0; }
  li > div:first-child { flex: 1; min-width: 0; }
  li p { margin: 2px 0 0; color: var(--c-texte-doux); max-width: 95ch; }
  strong { color: var(--c-texte-fort); font-weight: 600; }
  strong.attention { color: var(--c-attention-texte); }
  .gestes { flex: none; display: grid; justify-items: end; gap: var(--e-2); }
</style>
