<script lang="ts">
  // Commandes du vaisseau : six bascules qui disent l'état lu dans le jeu et, verrou ouvert, envoient
  // l'action du jeu correspondante. Rien ne part sans l'appui du joueur (licence du SDK).
  // Le VTOL n'a pas d'état dans la télémétrie : sa case ne montre que le bouton.
  import { Tuile, Icone, type NomIcone } from '@copilote/ui';
  import { etat } from '../lib/etat.svelte';
  import { commande, envoyer, proposee, suivreActions, RACCOURCIS } from '../lib/commande.svelte';
  import Verrou from '../composants/Verrou.svelte';

  $effect(suivreActions);

  const v = $derived(etat.vaisseau);
  const vol = $derived(etat.vol);
  /** `allume` : null quand le jeu ne transmet pas cet état. `alerte` : l'état mérite un coup d'œil. */
  const liste = $derived<{ id: string; nom: string; icone: NomIcone; action: string; allume: boolean | null; mot: string; alerte?: boolean }[]>([
    { id: 'feux', nom: 'Feux', icone: 'feux', action: RACCOURCIS.commandes.feux, allume: v ? v.lumieres : null, mot: !v ? 'État non transmis' : v.lumieres ? 'Allumés' : 'Éteints' },
    { id: 'train', nom: 'Train', icone: 'train', action: RACCOURCIS.commandes.train, allume: vol?.train ? vol.train !== 'rentre' : null,
      mot: vol?.train ? ({ rentre: 'Rentré', sortie: 'En sortie', sorti: 'Sorti', rentree: 'En rentrée' } as const)[vol.train] : 'État non transmis' },
    { id: 'vtol', nom: 'VTOL', icone: 'vtol', action: RACCOURCIS.commandes.vtol, allume: null, mot: 'État non transmis' },
    { id: 'couple', nom: 'Vol couplé', icone: 'couple', action: RACCOURCIS.commandes.couple, allume: vol ? !vol.decouple : null, mot: !vol ? 'État non transmis' : vol.decouple ? 'Découplé' : 'Couplé', alerte: !!vol?.decouple },
    { id: 'portes', nom: 'Portes', icone: 'portes', action: RACCOURCIS.commandes.portes, allume: v?.portes ? v.portes.verrouillees : null,
      mot: v?.portes ? (v.portes.ouvertes ? 'Ouvertes' : v.portes.verrouillees ? 'Verrouillées' : 'Sans verrou') : 'État non transmis', alerte: !!v?.portes?.ouvertes && !!vol && !vol.atterri },
    { id: 'pret', nom: 'Prêt au vol', icone: 'pret', action: RACCOURCIS.commandes.pret, allume: v?.energie ? v.energie.centrales && v.energie.moteurs : null,
      mot: v?.energie ? (v.energie.centrales && v.energie.moteurs ? 'Allumé' : 'En veille') : 'État non transmis' },
  ]);
</script>

<Tuile etiquette="Commandes" icone="commandes">
  {#snippet outils()}<Verrou court />{/snippet}
  <div class="grille">
    {#each liste as c (c.id)}
      {const retour = $derived(commande.retours[c.action])}
      <button type="button" class={['c-bascule', { allume: c.allume === true && !c.alerte, alerte: c.alerte }]} disabled={!proposee(c.action)} aria-pressed={c.allume ?? undefined}
        title={!proposee(c.action) ? "Le jeu ne propose pas cette action pour l'instant." : commande.deverrouille ? '' : "Ouvre d'abord le verrou pour envoyer la commande."}
        onclick={() => envoyer(c.action)}>
        <Icone nom={c.icone} />
        <span class="texte"><b>{c.nom}</b><small class={retour ? (retour.ok ? 'c-ton-ok' : 'c-ton-attention') : ''}>{retour ? retour.texte : c.mot}</small></span>
        {#if c.allume != null}<span class={['c-inter', { allume: c.allume }]}></span>{/if}
      </button>
    {/each}
  </div>
</Tuile>

<style>
  .grille { flex: 1; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); grid-auto-rows: 1fr; gap: var(--e-2); min-height: 0; }
  .texte { flex: 1; min-width: 0; display: flex; flex-direction: column; line-height: 1.2; }
  .texte b { font-size: var(--t-legende); font-weight: 600; white-space: nowrap; }
  .texte small { font-size: var(--t-mini); color: var(--c-texte-doux); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
</style>
