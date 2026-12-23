<script lang="ts">
  // Armes du vaisseau : le groupe actif, puis chaque arme avec son point d'état
  // (prête, en charge ou coupée). Tout vient de `etat.armes`.
  import { Tuile } from '@copilote/ui';
  import { etat } from '../lib/etat.svelte';

  const a = $derived(etat.armes);
  const etatArme = (x: { alimentee: boolean; prete: boolean }) => (x.prete ? 'prete' : x.alimentee ? 'alimentee' : 'coupee');
  const LIBELLE = { prete: 'Prête', alimentee: 'En charge', coupee: 'Coupée' } as const;
  const pretes = $derived(a ? a.liste.filter((x) => x.prete).length : 0);
  // Les armes identiques dans le même état tiennent sur une ligne (« 2 × CF-337 Panther »).
  const lignes = $derived.by(() => {
    const vues = new Map<string, { nom: string; etat: ReturnType<typeof etatArme>; hors: boolean; n: number }>();
    for (const arme of a?.liste ?? []) {
      const cle = `${arme.nom}|${etatArme(arme)}|${arme.dansGroupe}`;
      const l = vues.get(cle);
      if (l) l.n++;
      else vues.set(cle, { nom: arme.nom, etat: etatArme(arme), hors: !arme.dansGroupe, n: 1 });
    }
    return [...vues.values()];
  });
</script>

<Tuile etiquette="Armes" icone="armes" note={a?.liste.length ? `${pretes} sur ${a.liste.length} prêtes` : null}>
  {#if a?.liste.length}
    {#if a.groupe}<span class="c-legende">Groupe actif : <b>{a.groupe}</b></span>{/if}
    <ul>
      {#each lignes as l (l.nom + l.etat + l.hors)}
        <li class={[l.etat, { hors: l.hors }]}>
          <i class={['c-point', { attention: l.etat === 'alimentee', eteint: l.etat === 'coupee' }]} aria-hidden="true"></i>
          <span>{#if l.n > 1}<b>{l.n} ×</b> {/if}{l.nom}</span>
          <em class="c-mot">{LIBELLE[l.etat]}</em>
        </li>
      {/each}
    </ul>
  {:else if a}
    <span class="c-vide">Ce vaisseau n'annonce aucune arme.</span>
  {:else}
    <span class="c-vide">{etat.vaisseau ? "Le jeu ne transmet pas les armes de ce vaisseau." : "Les armes s'affichent ici quand tu es aux commandes."}</span>
  {/if}
</Tuile>

<style>
  .c-legende b { font-weight: 600; color: var(--c-texte); }
  ul { list-style: none; margin: 0; padding: 0; overflow: auto; min-height: 0; }
  ul { scrollbar-width: thin; }
  li b { margin-right: 4px; font-weight: 600; color: var(--c-accent-texte); }
  li { display: flex; align-items: center; gap: 10px; min-height: 31px; border-bottom: 1px solid rgba(140, 185, 255, 0.1); font-size: var(--t-legende); color: var(--c-texte-fort); }
  li:last-child { border-bottom: 0; }
  li span { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  em { font-style: normal; }
  .prete em { color: var(--c-ok); }
  .alimentee em { color: var(--c-attention); }
  .coupee { color: var(--c-texte-doux); }
  .hors { opacity: 0.6; }
</style>
