<script lang="ts">
  // Le rang du joueur auprès de chaque faction. Le jeu ne le donne à aucune app : il se règle ici.
  import { ListeDeroulante } from '@copilote/ui';
  import { cleRang, nomDe } from '@copilote/missions';
  import { echelleDe, reputationsUtiles } from '../lib/plans';
  import { donnees, mesPlans, reglerRang } from '../lib/plans.svelte';

  const d = $derived(donnees()!);
  const lignes = $derived(reputationsUtiles(d.cat.paquet).map((r) => {
    const e = d.cat.paquet.echelles[r.echelle];
    return {
      ...r,
      cle: cleRang(r.faction, r.echelle),
      nom: d.cat.paquet.factions[r.faction] ? nomDe(d.cat.paquet.factions[r.faction]) : r.faction,
      echelleNom: echelleDe(d.cat.paquet, r.echelle),
      choix: [{ id: '', nom: 'Pas réglé' }, ...(e?.rangs ?? []).map((x) => ({ id: x.id, nom: nomDe(x) }))],
    };
  }));
  // Certaines factions ont deux échelles : seule celle-là a besoin du nom de l'échelle.
  const double = $derived(new Set(lignes.filter((l) => lignes.some((x) => x !== l && x.faction === l.faction)).map((l) => l.cle)));
</script>

<section class="c-plaque">
  <p>Le jeu ne dit pas ton rang aux apps. Recopie-le depuis l'onglet Réputation du mobiGlas : les contrats que tu peux prendre passent alors en vert. Les factions qui donnent le plus de récompenses sont en premier.</p>
  <ul>
    {#each lignes as l (l.cle)}
      <li>
        <span><b>{l.nom}</b><small>{double.has(l.cle) ? `${l.echelleNom} · ` : ''}{l.contrats} contrat{l.contrats > 1 ? 's' : ''} à récompense</small></span>
        <ListeDeroulante value={mesPlans.rangs[l.cle] ?? ''} choix={l.choix} nom="Rang chez {l.nom}" onchange={(id) => reglerRang(l.cle, id)} />
      </li>
    {/each}
  </ul>
</section>

<style>
  section { min-height: 0; overflow: auto; flex: 1; }
  p { margin: 0 0 var(--e-3); max-width: 90ch; color: var(--c-texte-doux); line-height: 1.5; }
  ul { list-style: none; margin: 0; padding: 0 0 180px; display: grid; grid-template-columns: repeat(auto-fit, minmax(440px, 1fr)); gap: 0 var(--e-6); }
  li { display: grid; grid-template-columns: minmax(0, 1fr) 210px; align-items: center; gap: var(--e-3); padding: 8px 0; border-bottom: 1px solid rgba(140, 185, 255, 0.1); }
  li span { display: flex; flex-direction: column; min-width: 0; }
  b { font-weight: 550; color: var(--c-texte-fort); }
  small { font-size: var(--t-mini); color: var(--c-texte-doux); }
</style>
