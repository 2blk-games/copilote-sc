<script lang="ts">
  // Une grosse touche : ce qu'elle commande, l'état lu dans le jeu, et l'action envoyée d'un appui.
  // Verrou fermé, la touche est posée à plat : l'appui n'envoie rien et le verrou se signale (lib/commande).
  // Verrou ouvert, toutes les touches prennent leur relief d'un coup : c'est ce qui dit « armé », pas
  // un cadenas répété sur chacune. L'état lu dans le jeu se montre par un voyant à gauche.
  // Une action que le jeu ne propose pas n'est pas un bouton éteint : elle devient une simple lecture.
  import { Icone, type NomIcone } from '@copilote/ui';
  import { commande, envoyer, proposee } from '../lib/commande.svelte';
  import { etat } from '../lib/etat.svelte';

  let { nom, icone, action, mot = null, allume = null, alerte = false, maintienMs, suivi = allume != null, entier = false }: {
    nom: string; icone?: NomIcone; action: string; mot?: string | null; allume?: boolean | null; alerte?: boolean; maintienMs?: number;
    /** Le nom s'écrit en entier, sur autant de lignes qu'il faut : pour les libellés du jeu, jamais coupés. */
    entier?: boolean;
    /** `mot` est un état lu dans le jeu, que l'appui doit changer : s'il ne bouge pas, la touche le dit. */
    suivi?: boolean;
  } = $props();
  const retour = $derived(commande.retours[action]);
  const dispo = $derived(proposee(action));

  async function appuyer() {
    const r = await envoyer(action, maintienMs, nom, suivi ? () => mot ?? '' : undefined);
    if (r) navigator.vibrate?.(r.ok ? 25 : [30, 60, 30]);
  }
</script>

{#if !dispo}
  <div class={['touche', 'lecture', { alerte, entier }]}>
    {#if icone}<Icone nom={icone} taille={24} />{/if}
    <span class="textes"><b>{nom}</b><small>{mot ?? (commande.recues || !etat.actionsDisponibles ? 'Non proposé par le jeu' : 'En attente du jeu')}</small></span>
  </div>
{:else}
<button type="button" class={['touche', { entier, allume: allume === true && !alerte, alerte, ferme: !commande.deverrouille, refus: retour && !retour.ok }]} aria-pressed={allume ?? undefined} onclick={appuyer}>
  {#if icone}<Icone nom={icone} taille={24} />{/if}
  <span class="textes"><b>{nom}</b>{#if retour}<small class={retour.ok ? 'c-ton-ok' : 'c-ton-attention'}>{retour.texte}</small>{:else if mot}<small>{mot}</small>{/if}</span>
</button>
{/if}

<style>
  .touche { position: relative; box-sizing: border-box; display: flex; align-items: center; gap: 0.7rem; width: 100%; min-width: 0; min-height: 3.4rem; padding: 0.3rem 0.8rem 0.3rem 0.95rem; text-align: left; line-height: 1.15; color: var(--c-texte-doux);
    transition: background-color 0.2s, box-shadow 0.2s; }
  .textes { min-width: 0; display: flex; flex-direction: column; gap: 2px; }
  b { overflow-wrap: anywhere; font-size: 1.08rem; font-weight: 600; color: var(--c-texte-fort); display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; line-clamp: 2; overflow: hidden; }
  small { font-size: 0.92rem; font-weight: 500; color: var(--c-texte-doux); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  /* Un libellé du jeu : jamais coupé. Il passe à la ligne entre les mots, la touche grandit. */
  .entier b { display: block; overflow: visible; overflow-wrap: break-word; }
  .entier small { white-space: normal; overflow: visible; }
  /* Petit téléphone couché : la place va aux mots. */
  @media (orientation: landscape) and (max-width: 740px) { .touche { gap: 0.4rem; padding: 0.2rem 0.4rem 0.2rem 0.6rem; } .touche :global(svg) { width: 20px; height: 20px; } b { font-size: 1rem; } small { font-size: 0.88rem; } }

  /* Le voyant : un trait à gauche, allumé quand le jeu dit que c'est en marche. */
  button.touche::before { content: ''; position: absolute; left: 0; top: 22%; bottom: 22%; width: 3px; border-radius: 0 2px 2px 0; background: transparent; transition: background-color 0.2s, box-shadow 0.2s; }
  .allume { color: var(--c-ok); }
  .allume small { color: var(--c-ok-texte); }
  button.allume::before { background: var(--c-ok); box-shadow: 0 0 10px rgba(111, 227, 176, 0.7); }

  /* Verrou fermé : à plat, un filet, rien qui invite à appuyer. */
  .ferme { background: transparent; box-shadow: inset 0 0 0 1px rgba(140, 185, 255, 0.1); }
  .ferme b { font-weight: 550; color: var(--c-texte); }
  /* Verrou ouvert : le relief d'un bouton, et le vert de ce qui tourne. */
  button.touche:not(.ferme) { background: linear-gradient(180deg, rgba(140, 185, 255, 0.16), rgba(140, 185, 255, 0.08)); box-shadow: inset 0 0 0 1px var(--c-trait-fort), inset 0 1px 0 rgba(255, 255, 255, 0.07); }
  button.allume:not(.ferme) { background: linear-gradient(180deg, rgba(111, 227, 176, 0.17), rgba(111, 227, 176, 0.07)); box-shadow: inset 0 0 0 1px rgba(111, 227, 176, 0.5), inset 0 1px 0 rgba(255, 255, 255, 0.07); }

  .touche.alerte { background: var(--c-attention-fond); box-shadow: inset 0 0 0 1.5px var(--c-attention); color: var(--c-attention); }
  button.alerte::before { background: var(--c-attention); box-shadow: none; }
  .touche.refus { box-shadow: inset 0 0 0 1.5px var(--c-attention); }
  /* Une lecture : posée à plat, sans cadre de bouton, aussi lisible que le reste. */
  .lecture { border-radius: var(--r-moyen); box-shadow: inset 0 0 0 1px rgba(140, 185, 255, 0.1); }
  .lecture b { font-weight: 550; color: var(--c-texte); }
  .lecture small { white-space: normal; }
  .lecture.alerte { box-shadow: none; }
  button.touche:active:not(:disabled) { background: rgba(var(--rvb-accent), 0.3); }
</style>
