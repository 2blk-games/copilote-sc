<script lang="ts">
  // Tout ce que le joueur peut dire : l'allumer, le couper, et y ajouter ses propres mots.
  import { Tuile } from '@copilote/ui';
  import { allumee, COMMANDES, GROUPES_COMMANDES, reconnaitre, vocabulaire, type CommandeVocale } from '@copilote/voix';
  import { ecoute } from '../lib/voix-commandes.svelte';
  import { enregistrerVoix, voix } from '../lib/voix-reglages.svelte';

  const c = $derived(voix.commandes);
  const compte = $derived(COMMANDES.filter((x) => allumee(x, c.choix)).length);
  let ouverte: string | null = $state(null);
  let texte = $state('');
  let refus = $state('');

  function regler(x: CommandeVocale, oui: boolean) {
    const { [x.id]: _, ...reste } = c.choix;
    c.choix = allumee(x, {}) === oui ? reste : { ...reste, [x.id]: oui };
    enregistrerVoix();
  }
  function ouvrir(id: string) { ouverte = ouverte === id ? null : id; texte = ''; refus = ''; }
  function ajouter(e: SubmitEvent, x: CommandeVocale) {
    e.preventDefault();
    const p = texte.trim();
    if (!p) return;
    // Une phrase trop proche d'une autre commande ferait hésiter les deux.
    const lu = reconnaitre(p, vocabulaire({ ...Object.fromEntries(COMMANDES.map((y) => [y.id, true])) }, c.phrases), 'souple');
    if (lu.raison === 'vide') { refus = 'Trop court : prends au moins un mot de deux sons.'; return; }
    const proche = lu.proches.find((y) => y.id !== x.id);
    if (proche && proche.score > 0.72) { refus = `Trop proche de « ${proche.phrase} ».`; return; }
    c.phrases = { ...c.phrases, [x.id]: [...(c.phrases[x.id] ?? []), p] };
    enregistrerVoix();
    texte = '';
    refus = '';
  }
  function retirer(id: string, p: string) {
    const reste = (c.phrases[id] ?? []).filter((x) => x !== p);
    const { [id]: _, ...autres } = c.phrases;
    c.phrases = reste.length ? { ...autres, [id]: reste } : autres;
    enregistrerVoix();
  }
  const heure = (t: number) => new Date(t).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
</script>

<Tuile etiquette="Ce que tu peux dire" icone="contrat" note={`${compte} allumées sur ${COMMANDES.length}`}>
  {#each GROUPES_COMMANDES as g (g.id)}
    {const siennes = $derived(COMMANDES.filter((x) => x.groupe === g.id))}
    <details>
      <summary><b>{g.nom}</b> <span>{siennes.filter((x) => allumee(x, c.choix)).length} sur {siennes.length}</span></summary>
      {#if g.aide}<p class="doux">{g.aide}</p>{/if}
      <ul>
        {#each siennes as x (x.id)}
          <li>
            <div class="tete">
              <label><input type="checkbox" checked={allumee(x, c.choix)} onchange={(e) => regler(x, e.currentTarget.checked)} />
                <span class="quoi">{x.nom}<small>« {x.phrases[0]} »</small>{#if x.risque}<small class="c-ton-attention">{x.risque} Coupée d'origine.</small>{/if}</span></label>
              <button type="button" class="lien" aria-expanded={ouverte === x.id} onclick={() => ouvrir(x.id)}>{ouverte === x.id ? 'Fermer' : c.phrases[x.id]?.length ? `Tes mots (${c.phrases[x.id].length})` : 'Autres phrases'}</button>
            </div>
            {#if ouverte === x.id}
              <div class="mots">
                {#if x.phrases.length > 1}<p class="doux">Aussi : {x.phrases.slice(1).map((p) => `« ${p} »`).join(', ')}</p>{/if}
                {#each c.phrases[x.id] ?? [] as p (p)}<span class="mien">« {p} » <button type="button" aria-label="Retirer « {p} »" onclick={() => retirer(x.id, p)}>×</button></span>{/each}
                <form onsubmit={(e) => ajouter(e, x)}>
                  <input type="text" bind:value={texte} maxlength="60" placeholder="Ta façon de le dire" aria-label="Ajouter une phrase pour {x.nom}" />
                  <button type="submit" disabled={!texte.trim()}>Ajouter</button>
                </form>
                {#if refus}<p class="c-ton-attention" role="alert">{refus}</p>{/if}
              </div>
            {/if}
          </li>
        {/each}
      </ul>
    </details>
  {/each}
  <p class="doux">Jamais à la voix : s'éjecter, l'autodestruction, la sortie d'urgence et larguer la cargaison.</p>
</Tuile>

{#if ecoute.derniers.length}
  <Tuile etiquette="Dernières phrases" icone="horloge">
    <table>
      <tbody>
        {#each ecoute.derniers as d (d.t)}
          <tr><td class="heure">{heure(d.t)}</td><td>{d.texte ? `« ${d.texte} »` : 'Rien entendu'}</td><td>{d.commande?.nom ?? ''}</td><td class="doux">{d.suite}</td></tr>
        {/each}
      </tbody>
    </table>
  </Tuile>
{/if}

<style>
  details + details { border-top: 1px solid var(--c-trait); }
  summary { min-height: var(--cible); }
  summary b { flex: 1; font-weight: 600; color: var(--c-texte); }
  summary span { font-variant-numeric: tabular-nums; }
  ul { list-style: none; margin: 0 0 var(--e-3); padding: 0; }
  .tete { display: flex; align-items: center; gap: var(--e-3); min-height: 48px; }
  label { flex: 1; display: flex; align-items: center; gap: var(--e-3); min-width: 0; cursor: pointer; }
  .quoi { display: flex; flex-direction: column; min-width: 0; }
  small { color: var(--c-texte-doux); font-size: var(--t-legende); }
  small.c-ton-attention { color: var(--c-attention); }
  .doux { color: var(--c-texte-doux); }
  p { margin: 0; }
  .mots { display: flex; flex-wrap: wrap; align-items: center; gap: var(--e-2) var(--e-3); padding: 0 0 var(--e-3) 48px; }
  .mots p { flex-basis: 100%; }
  .mien { padding-left: var(--e-3); border-radius: var(--r-moyen); background: var(--c-accent-fond); }
  .mien button { min-width: 36px; padding: 0; background: none; box-shadow: none; }
  form { display: flex; gap: var(--e-2); flex: 1 1 260px; }
  form input { flex: 1; min-width: 0; }
  table { width: 100%; border-collapse: collapse; }
  td { padding: var(--e-2) var(--e-3) var(--e-2) 0; border-top: 1px solid var(--c-trait); vertical-align: top; }
  tr:first-child td { border-top: 0; }
  .heure { white-space: nowrap; color: var(--c-texte-doux); font-variant-numeric: tabular-nums; }
</style>
