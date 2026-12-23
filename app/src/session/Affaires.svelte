<script lang="ts">
  // « Mes affaires » : où tu as quitté tes vaisseaux (d'après le journal), ce que tu as laissé
  // où (noté par toi), et tes notes de bord. Le jeu ne donne ni l'inventaire ni la flotte.
  import { Tuile, formatDuree } from '@copilote/ui';
  import { depotsParLieu, vaisseauxVus, type Depot, type Ev } from '@copilote/session';
  import { etat, horloge } from '../lib/etat.svelte';
  import { carnet, enregistrerCarnet, nouvelId } from '../lib/session.svelte';

  let { evenements }: { evenements: Ev[] } = $props();

  const vaisseaux = $derived(vaisseauxVus(evenements));
  const ici = $derived(etat.lieu?.chemin[etat.lieu.chemin.length - 1] ?? '');

  let quoi = $state('');
  let quantite = $state('');
  let lieu = $state('');
  let lieuTouche = $state(false);
  let recherche = $state('');
  $effect(() => { if (!lieuTouche) lieu = ici; });

  const groupes = $derived(depotsParLieu(carnet.depots, recherche));
  const lieuxConnus = $derived([...new Set(carnet.depots.map((d) => d.lieu.trim()).filter(Boolean))].sort());

  function noter(e: SubmitEvent) {
    e.preventDefault();
    if (!quoi.trim()) return;
    carnet.depots.push({ id: nouvelId(), quoi: quoi.trim(), quantite: quantite.trim(), lieu: lieu.trim(), noteLe: Date.now() });
    enregistrerCarnet();
    quoi = '';
    quantite = '';
  }
  function retirer(d: Depot) {
    carnet.depots = carnet.depots.filter((x) => x.id !== d.id);
    enregistrerCarnet();
  }
  const ilYA = (ms: number) => {
    const s = (horloge.maintenant - ms) / 1000;
    return s < 86_400 ? `il y a ${formatDuree(Math.max(60, s))}` : `le ${new Date(ms).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}`;
  };
</script>

<datalist id="lieux-depots">{#each lieuxConnus as n (n)}<option value={n}></option>{/each}</datalist>

<div class="grille">
  <div class="colonne">
    <Tuile etiquette="Tes vaisseaux" icone="vaisseau" note={vaisseaux.length ? `${vaisseaux.length} piloté${vaisseaux.length > 1 ? 's' : ''}` : null}>
      <ul>
        {#each vaisseaux as v (v.classe)}
          <li>
            <div><strong>{v.modele}</strong> <span class="c-legende">{v.constructeur}</span></div>
            <div class="ou">{v.lieu ?? 'Lieu inconnu'}</div>
            <span class="c-legende">Quitté {ilYA(v.quitteLe)}</span>
          </li>
        {:else}
          <li class="c-vide">Aucun vaisseau dans le journal pour l'instant.</li>
        {/each}
      </ul>
      <span class="c-legende">C'est le dernier endroit où tu as lâché les commandes, lu dans le journal du jeu. L'app ne sait pas si le vaisseau a été rangé, déplacé par un autre ou détruit depuis.</span>
    </Tuile>
    <Tuile etiquette="Notes de bord" icone="journal">
      <textarea bind:value={carnet.notes} onchange={enregistrerCarnet} rows="7" placeholder="Ce que tu veux retrouver la prochaine fois : où tu en es, un rendez-vous, un prix vu en boutique, une idée de sortie…"></textarea>
    </Tuile>
  </div>

  <Tuile etiquette="Ce que j'ai laissé où" icone="lieu" note={carnet.depots.length ? `${carnet.depots.length} ligne${carnet.depots.length > 1 ? 's' : ''}` : null}>
    <form onsubmit={noter}>
      <input type="text" bind:value={quoi} placeholder="Quoi ? Ex. : armure lourde, 12 SCU d'or raffiné" maxlength="80" aria-label="Ce que tu laisses" />
      <input type="text" class="court" bind:value={quantite} placeholder="Combien" maxlength="20" aria-label="Quantité" />
      <input type="text" list="lieux-depots" bind:value={lieu} oninput={() => (lieuTouche = true)} placeholder="Où" maxlength="60" aria-label="Lieu" />
      <button type="submit" class="principal" disabled={!quoi.trim()}>Noter</button>
    </form>
    {#if carnet.depots.length > 4}
      <input type="search" bind:value={recherche} placeholder="Chercher un objet ou un lieu" aria-label="Chercher dans mes affaires" />
    {/if}
    <div class="groupes">
      {#each groupes as g (g.lieu)}
        <section>
          <h3>{g.lieu}{#if g.lieu === ici}<span class="c-etiq actif">Tu y es</span>{/if}</h3>
          <ul class="depots">
            {#each g.depots as d (d.id)}
              <li>
                <span class="quoi">{d.quoi}</span>
                {#if d.quantite}<b>{d.quantite}</b>{/if}
                <span class="c-legende">noté {ilYA(d.noteLe)}</span>
                <button type="button" class="petit" onclick={() => retirer(d)} aria-label="Retirer {d.quoi}">Repris</button>
              </li>
            {/each}
          </ul>
        </section>
      {:else}
        <span class="c-vide">{carnet.depots.length ? 'Rien ne correspond à ta recherche.' : 'Note ici ce que tu laisses dans un inventaire local ou une raffinerie : la prochaine fois, tu sauras où aller le chercher.'}</span>
      {/each}
    </div>
    <span class="c-legende">Le jeu ne donne pas le contenu de tes inventaires : cette liste est la tienne, gardée sur ce PC. Le lieu proposé est celui où tu es.</span>
  </Tuile>
</div>

<style>
  .grille { display: grid; grid-template-columns: minmax(320px, 1fr) minmax(0, 1.6fr); gap: var(--e-3); align-items: start; }
  .colonne { display: flex; flex-direction: column; gap: var(--e-3); min-width: 0; }
  ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: var(--e-2); }
  ul:not(.depots) li:not(.c-vide) { display: grid; grid-template-columns: 1fr auto; gap: 2px var(--e-3); align-items: baseline; padding: 9px 11px; border-radius: var(--r-moyen); background: var(--c-voile); }
  li strong { color: var(--c-texte-fort); font-size: var(--t-titre); font-weight: 600; }
  .ou { color: var(--c-accent-texte); text-align: right; }
  li > .c-legende { grid-column: 1 / -1; }
  textarea { width: 100%; resize: vertical; font: inherit; padding: 10px 13px; border: 0; border-radius: var(--r-moyen); background: var(--c-creux); box-shadow: inset 0 0 0 1px var(--c-trait); color: var(--c-texte-fort); }
  textarea:focus-visible { outline: none; box-shadow: inset 0 0 0 1.5px var(--c-accent); }
  form { display: grid; grid-template-columns: 2fr 110px 1.3fr auto; gap: var(--e-2); }
  form input { min-width: 0; }
  .groupes { display: flex; flex-direction: column; gap: var(--e-3); max-height: calc(100 * var(--vh, 1vh) - 330px); overflow: auto; }
  h3 { display: flex; align-items: center; gap: var(--e-3); margin: 0 0 6px; font-size: var(--t-mini); font-weight: 600; letter-spacing: var(--capitales); text-transform: uppercase; color: var(--c-accent-texte); }
  .depots li { display: flex; align-items: center; gap: var(--e-3); min-height: 40px; padding: 0 0 0 11px; border-bottom: 1px solid rgba(140, 185, 255, 0.1); }
  .depots .quoi { flex: 1; min-width: 0; color: var(--c-texte-fort); }
  .depots b { font-variant-numeric: tabular-nums; font-weight: 600; }
  @container (max-width: 900px) { .grille { grid-template-columns: 1fr; } }
</style>
