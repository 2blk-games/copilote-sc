<script lang="ts">
  // « Livraisons » : choisir un lieu, voir quels contrats de transport peuvent y retirer ou y livrer du fret,
  // regroupés par ce qu'ils ont à l'autre bout. Sert à choisir des contrats qui se font dans le même trajet.
  // Ce sont les lieux possibles d'après les fichiers du jeu : le serveur tire le trajet réel à chaque offre.
  import { onMount } from 'svelte';
  import { ListeDeroulante, Onglets, Tuile } from '@copilote/ui';
  import { filtrer, frequentation, nomMarchandise, normaliser, replier, tournees, RANGS_TRANSPORT, type Sens } from '@copilote/encyclopedie';
  import { chargerLivraisons, lesLivraisons, lIndex, reglagesLivraisons as r } from '../lib/encyclopedie.svelte';

  let message = $state('');
  onMount(() => { chargerLivraisons().catch((e) => (message = `Données illisibles : ${e}`)); });

  const p = $derived(lesLivraisons());
  const index = $derived(lIndex());
  // Nom des astres d'après la carte : « Stanton1a » → « Arial ».
  const astres = $derived(new Map((index?.sources.carte?.astres ?? []).filter((a) => a.fiche).map((a) => [a.fiche as string, a.nom])));
  function astre(code: string | null): string {
    if (!code) return '';
    const region = code.match(/^Region([A-D])$/);
    return astres.get(code) ?? (region ? `Pyro, région ${region[1]}` : code.replace(/_/g, '-'));
  }

  const choixRangs = [{ id: '', nom: 'Tous les rangs' }, ...RANGS_TRANSPORT.map((x) => ({ id: x, nom: `Jusqu'au rang ${x}` }))];
  const contrats = $derived(p ? filtrer(p, { rang_max: r.rang || null }) : []);
  const passages = $derived(p ? frequentation(p, contrats) : []);
  const nombre = (i: number) => (r.sens === 'depart' ? passages[i]?.departs : passages[i]?.arrivees) ?? 0;
  const lieux = $derived.by(() => {
    if (!p) return [];
    const q = normaliser(r.recherche);
    return p.lieux
      .map((l, i) => ({ l, i, n: nombre(i) }))
      .filter((x) => x.n > 0 && (!q || normaliser(`${x.l.nom} ${astre(x.l.astre)}`).includes(q)))
      .sort((a, b) => b.n - a.n || a.l.nom.localeCompare(b.l.nom));
  });
  const choisi = $derived(p && r.lieu != null && nombre(r.lieu) > 0 ? r.lieu : (lieux[0]?.i ?? null));
  const groupes = $derived(p && choisi != null ? tournees(p, choisi, r.sens, contrats) : []);
  const total = $derived(groupes.reduce((s, g) => s + g.contrats.length, 0));
  const nomLieu = (i: number) => p!.lieux[i].nom;
  const autreBout = $derived(r.sens === 'depart' ? 'Livraison' : 'Retrait');
</script>

{#if p}
  <div class="deux">
    <section class="c-plaque gauche" aria-label="Choix du lieu">
      <Onglets nom="Sens" choix={[{ id: 'depart', nom: 'Je pars de' }, { id: 'arrivee', nom: 'Je vais à' }]} actif={r.sens} onchoisir={(id: string) => (r.sens = id as Sens)} />
      <input type="search" placeholder="Une station, un avant-poste, une lune…" aria-label="Chercher un lieu" bind:value={r.recherche} />
      <ListeDeroulante bind:value={r.rang} choix={choixRangs} nom="Rang de transporteur" />
      <p class="c-legende compte" role="status">{lieux.length} lieu{lieux.length > 1 ? 'x' : ''}</p>
      <ul class="liste">
        {#each lieux as x (x.i)}
          <li>
            <button type="button" class={{ ligne: true, choisie: x.i === choisi }} aria-current={x.i === choisi} onclick={() => (r.lieu = x.i)}>
              <span class="noms"><b>{x.l.nom}</b><small>{astre(x.l.astre)}</small></span>
              <span class="c-n3">{x.n}</span>
            </button>
          </li>
        {:else}
          <li class="c-vide rien">Aucun lieu ne correspond.</li>
        {/each}
      </ul>
    </section>

    <div class="fiche">
      {#if choisi != null}
        <header>
          <h2>{nomLieu(choisi)}</h2>
          <p class="c-legende">
            {astre(p.lieux[choisi].astre)} · {total} contrat{total > 1 ? 's' : ''} {r.sens === 'depart' ? 'peuvent y retirer du fret' : 'peuvent y livrer'}, en {groupes.length} groupe{groupes.length > 1 ? 's' : ''}.
            Les contrats d'un même groupe ont les mêmes lieux possibles à l'autre bout.
          </p>
        </header>
        {#each groupes as g (g.autres.join(',') + g.sur)}
          {const lignes = $derived(replier(g.contrats))}
          <Tuile etiquette={`${autreBout} : ${g.autre_sur ? nomLieu(g.autres[0]) : `un lieu parmi ${g.autres.length}`}`} icone="lieu" note={`${g.contrats.length} contrat${g.contrats.length > 1 ? 's' : ''}`}>
            <div class="mots">
              <span class={['c-mot', g.sur ? 'c-ton-ok' : 'c-ton-attention']}>{g.sur ? (r.sens === 'depart' ? 'Retrait toujours ici' : 'Livraison toujours ici') : 'Ici ou ailleurs, selon l\'offre'}</span>
              {#if g.autre_sur}<span class="c-mot c-ton-ok">Autre bout connu</span>{/if}
            </div>
            {#if !g.autre_sur}
              <p class="autres">{#each g.autres as i, n (i)}{n ? ', ' : ''}<button type="button" class="lien" onclick={() => (r.lieu = i)}>{nomLieu(i)}</button>{/each}</p>
            {/if}
            <table class="c-tableau">
              <thead><tr><th>Contrat</th><th>Donneur</th><th>Fret</th><th class="nombre">Caisse max</th><th class="nombre">Arrêts</th></tr></thead>
              <tbody>
                {#each lignes as l (l.ids[0])}
                  <tr>
                    <td>{l.titre}{#if l.ids.length > 1}<span class="doux"> × {l.ids.length}</span>{/if}</td>
                    <td class="doux">{l.donneur ?? ''}</td>
                    <td class="doux">{l.marchandises.slice(0, 4).map(nomMarchandise).join(', ')}{l.marchandises.length > 4 ? ` et ${l.marchandises.length - 4} autres` : ''}</td>
                    <td class="nombre">{l.scu_max_caisse ? `${l.scu_max_caisse} SCU` : ''}</td>
                    <td class="nombre">{l.arrets}</td>
                  </tr>
                {/each}
              </tbody>
            </table>
          </Tuile>
        {/each}
      {:else}
        <p class="c-vide">Aucun contrat de transport à ce rang.</p>
      {/if}
      <p class="c-legende">
        Lieux possibles d'après les fichiers du jeu {p.version_jeu}. Le serveur tire le vrai trajet quand il propose le contrat, et fixe la paie : ni l'un ni l'autre n'est dans les fichiers.
        Les titres et les rangs sont ceux du jeu. « × 3 » : trois contrats qui ne diffèrent que par la marchandise.
      </p>
    </div>
  </div>
{:else if message}<p class="c-vide" role="alert">{message}</p>
{:else}<p class="c-vide">Lecture des contrats de transport…</p>{/if}

<style>
  .deux { flex: 1; min-height: 0; display: grid; grid-template-columns: minmax(300px, 400px) minmax(0, 1fr); gap: var(--e-4); }
  .gauche { display: flex; flex-direction: column; gap: var(--e-2); min-height: 0; padding: 14px; }
  .compte { margin: 2px 0 0; }
  .liste { flex: 1; min-height: 0; overflow: auto; list-style: none; margin: 0 -14px -14px; padding: 0 8px 8px; border-top: 1px solid var(--c-trait); }
  .ligne { display: flex; align-items: center; gap: var(--e-2); width: 100%; min-height: 50px; padding: 6px 10px; background: none; box-shadow: none; text-align: left; font-weight: 400; }
  .ligne:hover { background: var(--c-voile); box-shadow: none; }
  .ligne.choisie { background: var(--c-accent-fond); box-shadow: inset 2px 0 0 var(--c-accent); }
  .noms { flex: 1; min-width: 0; display: flex; flex-direction: column; }
  .noms b { font-weight: 550; font-size: var(--t-petit); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .noms small { font-size: var(--t-mini); color: var(--c-texte-doux); }
  .rien { padding: var(--e-4) 10px; }
  .fiche { min-width: 0; min-height: 0; overflow: auto; display: flex; flex-direction: column; gap: var(--e-3); }
  .fiche > :global(*) { flex: none; }
  h2 { margin: 0 0 4px; font-size: var(--t-ecran); }
  p { margin: 0; }
  .mots { display: flex; flex-wrap: wrap; gap: var(--e-3); margin-bottom: var(--e-2); }
  .autres { font-size: var(--t-petit); margin-bottom: var(--e-2); }
  .doux { color: var(--c-texte-doux); }
  .lien { display: inline; padding: 0; min-height: 0; height: auto; background: none; box-shadow: none; color: var(--c-accent); font-weight: 500; font-size: inherit; }
  .lien:hover { text-decoration: underline; background: none; box-shadow: none; }
</style>
