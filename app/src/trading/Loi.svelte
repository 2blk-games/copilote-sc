<script lang="ts">
  // La loi là où tu es : ce qu'il ne faut pas transporter, les substances contrôlées et leur seuil,
  // ce que coûte la fourrière, et la liste des infractions du jeu. Lu dans les fiches du patch, rien n'est deviné.
  import { onMount } from 'svelte';
  import { Tuile, formatNombre } from '@copilote/ui';
  import { juridictionDuLieu, listeInfractions, loiLocale, type Marchandise, type PaquetLoi } from '@copilote/encyclopedie';
  import { etat } from '../lib/etat.svelte';

  let paquet = $state.raw<PaquetLoi | null>(null);
  let erreur = $state('');
  let choisie = $state<string | null>(null);
  let texte = $state('');

  onMount(() => {
    import('../../../donnees/patchs/5.0.0/loi.json')
      .then((p) => { paquet = p.default as unknown as PaquetLoi; })
      .catch((e) => { erreur = String(e); });
  });

  const SYSTEMES: Record<string, string> = { stanton: 'Stanton', pyro: 'Pyro', nyx: 'Nyx', ellis: 'Ellis' };
  const juridictions = $derived(
    paquet ? Object.values(paquet.juridictions).filter((j) => !j.prison).sort((a, b) => (a.systeme ?? '').localeCompare(b.systeme ?? '') || a.nom.localeCompare(b.nom)) : []);
  // Là où tu es d'après le jeu, tant que tu n'as rien choisi.
  const ici = $derived(paquet ? juridictionDuLieu(paquet, etat.lieu?.chemin ?? []) : null);
  const id = $derived(choisie ?? ici ?? 'uee');
  const loi = $derived(paquet ? loiLocale(paquet, id) : null);
  const normal = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const infractions = $derived(
    paquet ? listeInfractions(paquet).filter((i) => !texte.trim() || normal(`${i.nom} ${i.nom_fr ?? ''} ${i.description_fr ?? i.description ?? ''}`).includes(normal(texte.trim()))) : []);
  const nom = (m: { nom: string; nom_fr?: string | null }) => m.nom_fr ?? m.nom;
  const duree = (s: number) => (s >= 3600 ? `${(s / 3600).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} h` : `${Math.round(s / 60)} min`);
  const scu = (x: number | null) => (x === null ? '—' : `${x.toLocaleString('fr-FR', { maximumFractionDigits: 3 })} SCU`);
  const autre = (m: Marchandise) => (m.nom_fr && m.nom_fr !== m.nom ? m.nom : '');
</script>

{#if erreur}
  <p class="c-vide">La loi du jeu n'a pas pu être lue : {erreur}</p>
{:else if !paquet || !loi}
  <p class="c-vide">Lecture des fiches du jeu…</p>
{:else}
<div class="vue">
  <div class="filtres">
    <label><span class="c-legende">Juridiction</span>
      <select value={id} onchange={(e) => (choisie = e.currentTarget.value)}>
        {#each juridictions as j (j.id)}
          <option value={j.id}>{nom(j)}{j.systeme ? ` (${SYSTEMES[j.systeme] ?? j.systeme})` : ''}{j.id === ici ? ', là où tu es' : ''}</option>
        {/each}
      </select>
    </label>
    {#if choisie && ici && choisie !== ici}<button class="petit" onclick={() => (choisie = null)}>Revenir là où je suis</button>{/if}
    <span class="c-legende situation">
      {#if loi.chaine.length > 1}Applique aussi les règles de : {loi.chaine.slice(1).map(nom).join(', ')}.
      {:else if !loi.interdits.length && !loi.controles.length}Les fiches n'écrivent aucun interdit pour cette juridiction.{/if}
      {#if !ici && !choisie} Le jeu ne dit pas dans quelle juridiction tu es : celle de l'UEE est montrée.{/if}
    </span>
  </div>

  <div class="tuiles">
    <Tuile etiquette="Interdit de transporter" icone="commerce" ton={loi.interdits.length ? 'attention' : 'neutre'} note={`${loi.interdits.length}`}>
      {#if loi.interdits.length}
        <ul class="liste">{#each loi.interdits as m (m.id)}<li><b>{nom(m)}</b>{#if autre(m)}<span class="c-legende"> {autre(m)}</span>{/if}</li>{/each}</ul>
      {:else}<p class="c-legende">Rien d'écrit dans les fiches.</p>{/if}
    </Tuile>
    <Tuile etiquette="Substances contrôlées" icone="commerce" ton={loi.controles.length ? 'attention' : 'neutre'}>
      {#if loi.controles.length}
        <ul class="liste">
          {#each loi.controles as c (c.classe)}
            <li><span class="c-etiq">Classe {c.classe}</span> <b>{c.marchandises.map(nom).join(', ')}</b><span class="c-legende"> trafic au-delà de {scu(c.max_scu)}</span></li>
          {/each}
        </ul>
      {:else}<p class="c-legende">Rien d'écrit dans les fiches.</p>{/if}
    </Tuile>
    <Tuile etiquette="Fourrière" icone="vaisseau">
      {#if loi.fourriere.length}
        <table class="c-tableau">
          <thead><tr><th>Motif</th><th class="nombre">Durée</th><th class="nombre">Pour le sortir avant</th></tr></thead>
          <tbody>{#each loi.fourriere as f (f.nom)}<tr><td>{nom(f)}</td><td class="nombre">{duree(f.duree_s)}</td><td class="nombre">{formatNombre(f.amende_uec)} aUEC</td></tr>{/each}</tbody>
        </table>
      {:else}<p class="c-legende">Rien d'écrit dans les fiches.</p>{/if}
      {#if loi.vol_max_scu !== null}<p class="c-legende">Biens volés : trafic au-delà de {scu(loi.vol_max_scu)}.</p>{/if}
    </Tuile>
  </div>

  <div class="tableau">
  <Tuile etiquette="Infractions" icone="journal" note={`${infractions.length}`} nue>
    {#snippet outils()}<input type="search" bind:value={texte} placeholder="Chercher une infraction" aria-label="Chercher une infraction" />{/snippet}
    <div class="defile c-defile-bas">
      <table class="c-tableau">
        <thead><tr><th>Infraction</th><th>Gravité</th><th class="nombre">Mérites de prison</th><th>Ce que dit le jeu</th></tr></thead>
        <tbody>
          {#each infractions as i (i.id)}
            <tr>
              <td><span class="nom">{nom(i)}</span>{#if i.nom_fr && i.nom_fr !== i.nom}<span class="c-legende sous">{i.nom}</span>{/if}</td>
              <td>{#if i.crime}<span class="c-etiq c-ton-alerte">Crime</span>{:else}Délit{/if}{#if i.ignore_dans_le_groupe}<span class="c-legende sous">pas entre membres d'un groupe</span>{/if}</td>
              <td class="nombre">{i.merites ? formatNombre(i.merites) : '—'}</td>
              <td class="texte">{i.description_fr ?? i.description ?? ''}</td>
            </tr>
          {:else}
            <tr><td colspan="4" class="c-vide">Aucune infraction ne correspond.</td></tr>
          {/each}
        </tbody>
      </table>
    </div>
  </Tuile>
  </div>
  <p class="c-legende note">Fiches du jeu {paquet.meta.version_jeu}. Les montants des amendes ne sont pas montrés : leur calcul n'est pas écrit de façon sûre dans les fiches. Les classes A, B, C suivent l'ordre des fiches. La juridiction est déduite du lieu que donne le jeu (une planète de Stanton et ses lunes) ; ailleurs, choisis-la. « Mérites de prison » est la valeur écrite dans la fiche de l'infraction.</p>
</div>
{/if}

<style>
  .vue { height: 100%; display: flex; flex-direction: column; gap: var(--e-3); min-height: 0; }
  .filtres { flex: none; display: flex; gap: var(--e-3); align-items: end; flex-wrap: wrap; }
  label { display: flex; flex-direction: column; gap: 4px; }
  .situation { align-self: center; }
  .tuiles { flex: none; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: var(--e-3); }
  .liste { margin: 0; padding: 0; list-style: none; display: grid; gap: 6px; }
  .liste b, .nom { color: var(--c-texte-fort); font-weight: 600; }
  .tableau { flex: 1 1 auto; min-height: 220px; display: flex; }
  .tableau > :global(.tuile) { flex: 1; min-height: 0; }
  .defile { min-height: 0; overflow: auto; }
  table { width: 100%; }
  .defile thead th { position: sticky; top: 0; background: var(--c-fond-haut); z-index: 1; }
  .nombre { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .texte { max-width: 720px; color: var(--c-texte); }
  .c-legende.sous { display: block; }
  .liste .c-legende { margin-left: 8px; }
  .note { flex: none; margin: 0; max-width: 1500px; }
  @container (max-width: 1000px) { .tuiles { grid-template-columns: 1fr; } }
</style>
