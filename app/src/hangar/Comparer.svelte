<script lang="ts">
  // Comparateur de vaisseaux : jusqu'à quatre modèles côte à côte, équipement d'origine, la meilleure valeur de chaque ligne en avant.
  import { Tuile, formatNombre } from '@copilote/ui';
  import { comparer, nomAffiche, nomRole, victoires, type Arsenal, type GroupeMesure, type Vaisseau } from '@copilote/equipement';
  import { MAX_COMPARES, ajouterCompare, compares, maFlotte, regard, regarder, retirerCompare } from '../lib/hangar.svelte';
  import ChoixVaisseau from './ChoixVaisseau.svelte';
  import { aUEC, sansPrix, ventesDe } from '../lib/ventes.svelte';

  let { ars }: { ars: Arsenal } = $props();

  const GROUPES: Record<GroupeMesure, string> = { combat: 'Combat', defense: 'Défense', vol: 'Vol', voyage: 'Voyage', transport: 'Transport' };
  const vaisseaux = $derived(compares.ids.map((id) => ars.vaisseau(id)).filter((v): v is Vaisseau => !!v));
  const lignes = $derived(comparer(ars, vaisseaux));
  const gagnees = $derived(victoires(lignes, vaisseaux.length));
  const groupes = $derived((Object.keys(GROUPES) as GroupeMesure[])
    .map((g) => ({ g, lignes: lignes.filter((l) => l.mesure.groupe === g) })).filter((x) => x.lignes.length));
  const plein = $derived(vaisseaux.length >= MAX_COMPARES);
  // Raccourcis : le vaisseau regardé dans le Hangar (celui où tu es assis par défaut) et ta flotte.
  const proposes = $derived(
    [...new Set([regard.id, ...maFlotte.liste.map((p) => p.id)])]
      .map((id) => (id ? ars.vaisseau(id) : undefined))
      .filter((v): v is Vaisseau => !!v && !compares.ids.includes(v.id)).slice(0, 6));
  const n = (x: number | null, chiffres = 0) =>
    x === null ? '—' : chiffres ? x.toLocaleString('fr-FR', { maximumFractionDigits: chiffres }) : formatNombre(Math.round(x));
</script>

<div class="vue">
  <div class="ajout">
    {#if plein}
      <span class="c-legende">Quatre vaisseaux au plus : retires-en un pour en ajouter un autre.</span>
    {:else}
      <div class="champ"><ChoixVaisseau {ars} onchoisir={(v) => ajouterCompare(v.id)} invite="Ajouter un vaisseau à comparer : nom, constructeur ou rôle" /></div>
      {#each proposes as v (v.id)}
        <button class="petit" onclick={() => ajouterCompare(v.id)}>+ {nomAffiche(v)}</button>
      {/each}
    {/if}
  </div>

  {#if vaisseaux.length === 0}
    <p class="c-vide">Choisis deux vaisseaux ou plus pour les voir côte à côte : armes, boucliers, blindage, vitesses, saut quantique, soute.</p>
  {:else}
    <Tuile etiquette="Côte à côte" icone="vaisseau" note={vaisseaux.length > 1 ? 'Équipement d\'origine' : 'Ajoute un second vaisseau pour comparer'} nue>
      <div class="defile c-defile-bas">
        <table class="c-tableau" style="--colonnes:{vaisseaux.length}">
          <thead>
            <tr>
              <th></th>
              {#each vaisseaux as v, i (v.id)}
                {const achat = $derived(ventesDe({ classe: v.id })[0])}
                {const location = $derived(ventesDe({ classe: v.id }, 'location')[0])}
                <th class="tete">
                  <span class="nom">{nomAffiche(v)}</span>
                  <span class="c-legende">{nomRole(v.role) ?? ''}</span>
                  {#if vaisseaux.length > 1}<span class="c-legende">{gagnees[i]} ligne{gagnees[i] > 1 ? 's' : ''} en tête</span>{/if}
                  {#if achat}<span class="prix">{aUEC(achat.prix)}</span><span class="c-legende">chez {achat.terminal}</span>
                  {:else if !sansPrix()}<span class="c-legende">Aucun vendeur en jeu connu</span>{/if}
                  {#if location}<span class="c-legende">Location dès {aUEC(location.prix)} par jour</span>{/if}
                  <span class="outils">
                    <button class="petit" onclick={() => regarder(v.id)}>Équipement</button>
                    <button class="petit" onclick={() => retirerCompare(v.id)} aria-label={`Retirer ${nomAffiche(v)}`}>Retirer</button>
                  </span>
                </th>
              {/each}
            </tr>
          </thead>
          {#each groupes as { g, lignes: ls } (g)}
            <tbody>
              <tr class="groupe"><th colspan={vaisseaux.length + 1}>{GROUPES[g]}</th></tr>
              {#each ls as l (l.mesure.id)}
                <tr>
                  <td class="mesure">{l.mesure.nom}{#if l.mesure.mieux === 'bas'}<span class="c-legende"> moins, c'est mieux</span>{/if}</td>
                  {#each l.valeurs as x, i (i)}
                    <td class={{ valeur: true, tete: l.meilleurs.includes(i) }}>
                      <span class="chiffre">{n(x, l.mesure.chiffres)}{#if x !== null && l.mesure.unite}<span class="c-unite"> {l.mesure.unite}</span>{/if}</span>
                      {#if l.mesure.mieux && vaisseaux.length > 1}<div class="c-barre" style="--p:{x === null || !l.maxi ? 0 : (x / l.maxi) * 100}"><i></i></div>{/if}
                    </td>
                  {/each}
                </tr>
              {/each}
            </tbody>
          {/each}
        </table>
      </div>
    </Tuile>
    <p class="c-legende note">Fiches du jeu {ars.paquet.version_jeu}, équipement d'origine de chaque vaisseau : changer ses armes ou son moteur quantique change ces chiffres (onglets « Équipement » et « Quantique »). La valeur en tête de chaque ligne est mise en avant ; le nombre de lignes en tête est un repère, pas un verdict, un cargo et un chasseur ne font pas le même métier. « Blindage » est celui de la fiche, sans les points de structure de la coque que les fiches lues ne donnent pas. La soute compte les grilles de chargement d'origine. Un tiret : la fiche ne donne pas la valeur.</p>
  {/if}
</div>

<style>
  .vue { display: flex; flex-direction: column; gap: var(--e-3); height: 100%; }
  .ajout { flex: none; display: flex; gap: var(--e-3); align-items: center; flex-wrap: wrap; }
  .champ { flex: 1; min-width: 280px; max-width: 520px; }
  .vue > :global(.tuile) { flex: 0 1 auto; min-height: 0; display: flex; flex-direction: column; }
  .defile { min-height: 0; overflow: auto; }
  table { width: 100%; table-layout: fixed; }
  thead th { position: sticky; top: 0; background: var(--c-fond-haut); z-index: 1; vertical-align: top; }
  thead th:first-child, td.mesure { width: 300px; }
  th.tete { text-transform: none; letter-spacing: 0; }
  th.tete span { display: block; }
  th.tete .nom { color: var(--c-texte-fort); font-weight: 600; font-size: 1.05em; }
  th.tete .prix { margin-top: 6px; color: var(--c-texte-fort); font-weight: 600; font-variant-numeric: tabular-nums; }
  th.tete .outils { display: flex; gap: 6px; margin-top: 8px; }
  tr.groupe th { text-align: left; padding-top: var(--e-4); color: var(--c-accent, var(--c-texte-fort)); }
  td.valeur { font-variant-numeric: tabular-nums; }
  td.valeur .chiffre { display: block; }
  td.valeur.tete .chiffre { color: var(--c-texte-fort); font-weight: 700; }
  td.valeur:not(.tete) :global(.c-barre) { opacity: 0.45; }
  td.valeur :global(.c-barre) { margin-top: 6px; max-width: 220px; }
  td.mesure .c-legende { display: block; }
  .note { flex: none; margin: 0; max-width: 1500px; }
</style>
