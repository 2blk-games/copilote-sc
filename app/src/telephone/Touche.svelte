<script lang="ts">
  // Une grosse touche : ce qu'elle commande, l'état lu dans le jeu, et l'action envoyée d'un appui.
  // Verrou fermé, un cadenas le montre, l'appui n'envoie rien et le verrou se signale (lib/commande).
  // Une action que le jeu ne propose pas n'est pas un bouton éteint : elle devient une simple lecture.
  import { Icone, type NomIcone } from '@copilote/ui';
  import { commande, envoyer, proposee } from '../lib/commande.svelte';
  import { etat } from '../lib/etat.svelte';

  let { nom, icone, action, mot = null, allume = null, alerte = false, maintienMs, suivi = allume != null }: {
    nom: string; icone?: NomIcone; action: string; mot?: string | null; allume?: boolean | null; alerte?: boolean; maintienMs?: number;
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
  <div class={['touche', 'lecture', { alerte }]}>
    {#if icone}<Icone nom={icone} taille={24} />{/if}
    <span class="textes"><b>{nom}</b><small>{mot ?? (commande.recues || !etat.actionsDisponibles ? 'Non proposé par le jeu' : 'En attente du jeu')}</small></span>
  </div>
{:else}
<button type="button" class={['touche', { allume: allume === true && !alerte, alerte, ferme: !commande.deverrouille, refus: retour && !retour.ok }]} aria-pressed={allume ?? undefined} onclick={appuyer}>
  {#if icone}<Icone nom={icone} taille={24} />{/if}
  <span class="textes"><b>{nom}</b>{#if retour}<small class={retour.ok ? 'c-ton-ok' : 'c-ton-attention'}>{retour.texte}</small>{:else if mot}<small>{mot}</small>{/if}</span>
  {#if !commande.deverrouille}<i class="cadenas" aria-hidden="true"><Icone nom="verrou" taille={16} /></i>{/if}
</button>
{/if}

<style>
  .touche { position: relative; box-sizing: border-box; display: flex; align-items: center; gap: 0.7rem; width: 100%; min-width: 0; min-height: 3.4rem; padding: 0.3rem 0.8rem; text-align: left; line-height: 1.15; color: var(--c-texte-doux); }
  .textes { min-width: 0; display: flex; flex-direction: column; gap: 2px; }
  b { overflow-wrap: anywhere; font-size: 1.08rem; font-weight: 600; color: var(--c-texte-fort); display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; line-clamp: 2; overflow: hidden; }
  small { font-size: 0.92rem; font-weight: 500; color: var(--c-texte-doux); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  /* Petit téléphone couché : la place va aux mots. */
  @media (orientation: landscape) and (max-width: 740px) { .touche { gap: 0.4rem; padding: 0.2rem 0.4rem; } .touche :global(svg) { width: 20px; height: 20px; } b { font-size: 1rem; } small { font-size: 0.88rem; } }
  .allume { background: rgba(111, 227, 176, 0.1); box-shadow: inset 0 0 0 1.5px rgba(111, 227, 176, 0.55); color: var(--c-ok); }
  .alerte { background: var(--c-attention-fond); box-shadow: inset 0 0 0 1.5px var(--c-attention); color: var(--c-attention); }
  .refus { box-shadow: inset 0 0 0 1.5px var(--c-attention); }
  /* Une lecture : posée à plat, sans cadre de bouton, aussi lisible que le reste. */
  .lecture { border-radius: var(--r-moyen); box-shadow: inset 0 0 0 1px rgba(140, 185, 255, 0.1); }
  .lecture b { font-weight: 550; color: var(--c-texte); }
  .lecture small { white-space: normal; }
  .lecture.alerte { box-shadow: none; }
  /* Le nom s'arrête avant le cadenas. */
  .ferme .textes { padding-right: 0.7rem; }
  .cadenas { position: absolute; top: 6px; right: 7px; display: grid; color: var(--c-texte-doux); }
  .cadenas :global(svg) { width: 15px !important; height: 15px !important; }
  .touche:active:not(:disabled) { background: rgba(127, 208, 255, 0.3); }
</style>
