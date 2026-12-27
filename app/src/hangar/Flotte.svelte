<script lang="ts">
  // « Ma flotte » : les vaisseaux que tu possèdes, tenus par toi (le jeu ne donne pas la liste), avec un surnom,
  // une note, l'équipement que tu leur as monté, et le dernier endroit où le journal t'a vu les quitter.
  import { onMount } from 'svelte';
  import { Tuile, formatNombre } from '@copilote/ui';
  import { lignesFlotte, nomAffiche, nomRole, totalFlotte, type Arsenal, type Vaisseau, type VaisseauPossede } from '@copilote/equipement';
  import { vaisseauxVus, type Ev } from '@copilote/session';
  import { api } from '../lib/api';
  import { enregistrerFlotte, maFlotte, nouvelleCle, regarder } from '../lib/hangar.svelte';
  import ChoixVaisseau from './ChoixVaisseau.svelte';

  let { ars }: { ars: Arsenal } = $props();

  let evenements = $state.raw<Ev[]>([]);
  onMount(() => {
    api.derniersEvenements(2000).then((e) => (evenements = e as Ev[])).catch(() => {});
  });

  const lignes = $derived(lignesFlotte(ars, maFlotte.liste));
  const total = $derived(totalFlotte(lignes));
  const vus = $derived(vaisseauxVus(evenements));
  const lieuDe = (id: string) => vus.find((x) => x.classe.toLowerCase() === id.toLowerCase())?.lieu ?? null;
  /** Vaisseaux pilotés d'après le journal, connus du patch, et pas encore dans la flotte. */
  const aProposer = $derived([...new Set(vus.map((x) => ars.vaisseau(x.classe)))]
    .filter((v): v is Vaisseau => !!v && !maFlotte.liste.some((p) => p.id.toLowerCase() === v.id.toLowerCase())));

  function ajouter(v: Vaisseau) {
    maFlotte.liste.push({ cle: nouvelleCle(), id: v.id, surnom: '', note: '', choix: {}, ajouteLe: Date.now() });
    enregistrerFlotte();
  }
  function retirer(p: VaisseauPossede) {
    maFlotte.liste = maFlotte.liste.filter((x) => x.cle !== p.cle);
    enregistrerFlotte();
  }
  const n = (x: number) => formatNombre(Math.round(x));
</script>

<div class="haut">
  <ChoixVaisseau {ars} onchoisir={ajouter} invite="Ajouter un vaisseau à ma flotte : tape son nom" />
  {#if lignes.length}
    <span class="c-legende">{total.vaisseaux} vaisseau{total.vaisseaux > 1 ? 'x' : ''} · {total.places} place{total.places > 1 ? 's' : ''} d'équipage au total</span>
  {/if}
</div>

{#if maFlotte.erreur}<p class="erreur" role="alert">{maFlotte.erreur}</p>{/if}
{#if aProposer.length}
  <div class="propose">
    <span class="c-legende">Pilotés récemment d'après le journal :</span>
    {#each aProposer as v (v.id)}<button type="button" class="petit" onclick={() => ajouter(v)}>Ajouter {nomAffiche(v)}</button>{/each}
  </div>
{/if}

<Tuile etiquette="Ma flotte" icone="vaisseau" nue>
  {#if lignes.length}
    <table class="c-tableau">
      <thead><tr><th>Vaisseau</th><th>Surnom</th><th>Rôle</th><th class="nombre">Équipage</th><th class="nombre">Dég./s pilote</th><th class="nombre">Boucliers</th><th>Vu en dernier</th><th>Note</th><th></th></tr></thead>
      <tbody>
        {#each lignes as l (l.possede.cle)}
          <tr>
            <td>
              {#if l.vaisseau}
                <button type="button" class="lien" onclick={() => regarder(l.vaisseau!.id, l.possede.cle)} title="Voir et changer son équipement">{nomAffiche(l.vaisseau)}</button>
                {#if l.modifie}<span class="c-etiq actif">Équipement modifié</span>{/if}
              {:else}
                <span>{l.possede.id.replace(/_/g, ' ')}</span> <span class="c-legende">absent des fiches de ce patch</span>
              {/if}
            </td>
            <td><input type="text" bind:value={l.possede.surnom} onchange={enregistrerFlotte} placeholder="Surnom" maxlength="30" aria-label="Surnom" /></td>
            <td class="fixe">{nomRole(l.vaisseau?.role) ?? '—'}</td>
            <td class="nombre">{l.vaisseau?.equipage ?? '—'}</td>
            <td class="nombre fort">{l.bilan ? n(l.bilan.dpsPilote) : '—'}</td>
            <td class="nombre">{l.bilan ? n(l.bilan.boucliers.points) : '—'}</td>
            <td class="fixe">{lieuDe(l.possede.id) ?? '—'}</td>
            <td><input type="text" class="note" bind:value={l.possede.note} onchange={enregistrerFlotte} placeholder="Assurance, où il est rangé, ce qui manque…" maxlength="80" aria-label="Note" /></td>
            <td><button type="button" class="petit" onclick={() => retirer(l.possede)} aria-label="Retirer {l.vaisseau?.nom ?? l.possede.id} de ma flotte">Retirer</button></td>
          </tr>
        {/each}
      </tbody>
    </table>
  {:else}
    <p class="c-vide marge">Ta flotte est vide. Ajoute tes vaisseaux avec le champ au-dessus : tu retrouveras ici leur équipement, leurs dégâts par seconde et le dernier endroit où tu les as quittés.</p>
  {/if}
</Tuile>
<p class="c-legende pied">Le jeu ne donne pas la liste de tes vaisseaux : cette flotte est la tienne, gardée sur ce PC. « Vu en dernier » est le dernier endroit où tu as lâché les commandes d'un vaisseau de ce modèle, lu dans le journal du jeu. Clique sur un vaisseau pour régler son équipement.</p>

<style>
  .haut { display: grid; grid-template-columns: minmax(280px, 520px) auto; gap: var(--e-4); align-items: center; justify-content: start; margin-bottom: var(--e-3); }
  .erreur { margin: 0 0 var(--e-3); color: var(--c-danger-texte); }
  .propose { display: flex; gap: var(--e-2); align-items: center; flex-wrap: wrap; margin-bottom: var(--e-3); }
  table { width: 100%; }
  .nombre { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .fort { color: var(--c-texte-fort); font-weight: 600; }
  .lien { border: 0; background: none; padding: 0; font: inherit; font-weight: 600; color: var(--c-accent-texte); cursor: pointer; text-align: left; }
  .lien:hover { text-decoration: underline; }
  td input { width: 100%; min-width: 110px; }
  td input.note { min-width: 240px; }
  .lien { margin-right: 8px; }
  th, .lien { white-space: nowrap; }
  .marge { padding: var(--e-4); }
  .pied { margin: var(--e-3) 0 0; max-width: 1100px; }
</style>
