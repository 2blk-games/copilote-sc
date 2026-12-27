<script lang="ts">
  // En combat : la coque et ses boucliers, l'état des armes, et les leurres en très gros.
  // En 5.0 le jeu n'ouvre pas les leurres aux applis : les deux cases disent alors ce qu'il en reste.
  import { formatNombre } from '@copilote/ui';
  import { basculesTelephone } from '../bascules';
  import { commande, proposee, RACCOURCIS, suivreActions } from '../../lib/commande.svelte';
  import { etat } from '../../lib/etat.svelte';
  import { liaison } from '../liaison.svelte';
  import Coque from '../Coque.svelte';
  import Touche from '../Touche.svelte';

  $effect(suivreActions);

  const missile = $derived(
    etat.alarmes?.misl === 'majeur' ? { ton: 'danger', texte: 'Missile en approche' } :
    etat.alarmes?.misl === 'mineur' ? { ton: 'attention', texte: 'Missile verrouillé' } :
    { ton: '', texte: etat.alarmes ? 'Aucun missile' : 'Alarmes non transmises' });
  const vol = $derived(etat.vol);
  const boost = $derived(vol ? Math.round(Math.min(1, Math.max(0, vol.boostReserves)) * 100) : null);
  const armes = $derived(etat.armes?.liste.filter((a) => a.dansGroupe) ?? []);
  const pretes = $derived(armes.filter((a) => a.prete).length);
  const reste = (genre: 'leurre' | 'brouillage') => etat.armes?.leurres.find((x) => x.genre === genre)?.quantite ?? null;
  const MODES = { nav: 'NAV', scm: 'SCM', furtif: 'Furtif' } as const;
  // Rien ici qui coupe un système ou ouvre une porte : une touche ratée en combat ne doit pas éteindre le vaisseau.
  const touches = $derived([
    { nom: 'NAV / SCM', icone: 'vitesse' as const, action: RACCOURCIS.commandes.mode, mot: etat.vaisseau?.modeMaitre ? MODES[etat.vaisseau.modeMaitre] : null },
    ...['couple', 'feux', 'verrou'].flatMap((id) => basculesTelephone(etat).filter((b) => b.id === id)).map((b) => ({ ...b, mot: b.allume == null ? null : b.mot })),
  ].filter((t) => proposee(t.action)));
  const leurresFermes = $derived(commande.recues && !proposee(RACCOURCIS.defense.leurre) && !proposee(RACCOURCIS.defense.brouillage));
</script>

<div class="t-vue combat">
  <Coque />
  <section class="t-bloc etat">
    <p class={['missile', missile.ton]}><b>{missile.texte}</b></p>
    <dl>
      <div><dt>Vitesse</dt><dd>{vol ? formatNombre(vol.vitesseMs) : '—'}<span class="t-unite">m/s</span></dd></div>
      <div><dt>Boost</dt><dd class={{ bas: vol != null && (vol.boostCritique || vol.boostReserves < 0.3) }}>{boost ?? '—'}<span class="t-unite">%</span></dd></div>
      <div><dt>Armes prêtes</dt><dd class={{ bas: armes.length > 0 && pretes === 0 }}>{armes.length ? pretes : '—'}{#if armes.length}<span class="t-unite">sur {armes.length}</span>{/if}</dd></div>
    </dl>
  </section>
  <section class="touches" aria-label="Défense">
    {#if !liaison.actions || !etat.actionsDisponibles}
      <p class="avis">{liaison.actions ? 'Le jeu n\'accepte pas d\'actions pour l\'instant : active « Game Telemetry Actions » dans ses options.' : 'Les actions depuis le téléphone sont coupées sur le PC.'}</p>
    {/if}
    {#each [{ nom: 'Leurre', icone: 'leurre', genre: 'leurre' }, { nom: 'Brouillage', icone: 'brouilleur', genre: 'brouillage' }] as const as d (d.genre)}
      {const n = $derived(reste(d.genre))}
      <div class="grosse"><Touche nom={d.nom} icone={d.icone} action={RACCOURCIS.defense[d.genre]} mot={n == null ? null : n === 0 ? 'Vide' : `Reste ${n}`} alerte={missile.ton === 'danger' && d.genre === 'leurre' && commande.deverrouille} /></div>
    {/each}
    {#each touches as t, i (t.action)}
      {#if i === touches.length - 1 && touches.length % 2 === 1}<div class="large"><Touche {...t} /></div>{:else}<Touche {...t} />{/if}
    {/each}
    {#if liaison.actions && etat.actionsDisponibles && leurresFermes}<p class="avis doux">Leurres à larguer avec tes touches : le jeu ne les ouvre pas aux applis. Ici, ce qu'il en reste.</p>{/if}
  </section>
</div>

<style>
  .combat { grid-template: minmax(0, 0.95fr) auto / minmax(0, 1fr) minmax(0, 1fr); }
  .etat { display: flex; flex-direction: column; justify-content: space-between; gap: 0.6rem; overflow: hidden; }
  p { margin: 0; }
  .missile { padding: 0.5rem 0.7rem; border-radius: var(--r-moyen); background: var(--c-voile); font-size: 1.15rem; line-height: 1.15; }
  .missile b { font-weight: 600; }
  .missile.attention { background: var(--c-attention-fond); color: var(--c-attention-texte); }
  .missile.danger { background: var(--c-danger); color: var(--c-sur-danger); font-size: 1.35rem; }
  dl { flex: 1; margin: 0; display: flex; flex-direction: column; justify-content: space-around; gap: 0.4rem; }
  dl div { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 0 0.6rem; }
  dt { font-size: 1.05rem; color: var(--c-texte-doux); }
  dd { margin: 0; font-size: 2rem; font-stretch: 86%; font-weight: 600; line-height: 1.05; font-variant-numeric: tabular-nums; color: var(--c-texte-fort); white-space: nowrap; }
  dd.bas { color: var(--c-danger); }
  .touches { grid-column: 1 / -1; display: grid; grid-template-columns: 1fr 1fr; grid-auto-rows: minmax(3.4rem, auto); gap: 8px; min-height: 0; }
  .grosse { display: grid; min-height: 7.6rem; }
  /* Nombre impair de touches : la dernière prend la rangée, pas de case vide à côté. */
  .large { grid-column: 1 / -1; display: grid; }
  .grosse :global(.touche) { flex-direction: column; justify-content: center; gap: 0.5rem; text-align: center; }
  .grosse :global(.textes) { max-width: 100%; }
  .grosse :global(svg) { width: 34px; height: 34px; }
  .grosse :global(b) { font-size: 1.45rem; }
  .grosse :global(small) { font-size: 1.15rem; }
  .avis { grid-column: 1 / -1; align-self: center; font-size: var(--t-mini); color: var(--c-attention-texte); }
  .avis.doux { color: var(--c-texte-doux); }
  @media (orientation: landscape) {
    .combat { grid-template: minmax(0, 1fr) / minmax(0, 1fr) minmax(0, 0.9fr) minmax(0, 1.6fr); }
    .touches { grid-column: auto; grid-template-rows: minmax(0, 1.8fr); grid-auto-rows: minmax(0, 1fr); gap: 6px; }
    .touches:has(> .avis:first-child) { grid-template-rows: auto minmax(0, 1.6fr); }
    .avis.doux { align-self: end; }
    .grosse { min-height: 0; }
    .touches :global(.touche) { min-height: 0; }
  }
</style>
