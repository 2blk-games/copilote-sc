<script lang="ts">
  // « Livraisons » : choisir un lieu, voir quels contrats de transport peuvent y retirer ou y livrer du fret,
  // regroupés par ce qu'ils ont à l'autre bout. Sert à choisir des contrats qui se font dans le même trajet.
  // Ce sont les lieux possibles d'après les fichiers du jeu : le serveur tire le trajet réel à chaque offre.
  import { onMount } from 'svelte';
  import { ListeDeroulante, Onglets, Tuile } from '@copilote/ui';
  import { astreDuFichier, filtrer, frequentation, nomLieuLivraison, nomMarchandise, normaliser, replier, tournees, RANGS_TRANSPORT, type LieuLivraison, type Sens, type Tournee } from '@copilote/encyclopedie';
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
    // Carte pas encore lue, ou astre qu'elle ne connaît pas : le système plutôt qu'un code du jeu.
    return astres.get(code) ?? (region ? `Pyro, région ${region[1]}` : /^Stanton\d/.test(code) ? 'Stanton' : code.replace(/_/g, '-'));
  }
  // Trois avant-postes de Pyro s'appellent « Windfall » : l'astre écrit dans le nom du fichier les départage.
  const homonymes = $derived.by(() => {
    const n = new Map<string, number>();
    for (const l of p?.lieux ?? []) n.set(nomLieuLivraison(l), (n.get(nomLieuLivraison(l)) ?? 0) + 1);
    return new Set([...n].filter(([, k]) => k > 1).map(([nom]) => nom));
  });
  const precision = (l: LieuLivraison) => (homonymes.has(nomLieuLivraison(l)) ? astres.get(astreDuFichier(l) ?? '') : undefined);
  const ou = (l: LieuLivraison) => [precision(l), astre(l.astre)].filter(Boolean).join(' · ');

  const choixRangs = [{ id: '', nom: 'Tous les rangs' }, ...RANGS_TRANSPORT.map((x) => ({ id: x, nom: `Jusqu'au rang ${x}` }))];
  const contrats = $derived(p ? filtrer(p, { rang_max: r.rang || null }) : []);
  const passages = $derived(p ? frequentation(p, contrats) : []);
  const nombre = (i: number) => (r.sens === 'depart' ? passages[i]?.departs : passages[i]?.arrivees) ?? 0;
  const lieux = $derived.by(() => {
    if (!p) return [];
    const mots = normaliser(r.recherche).split(' ');
    return p.lieux
      .map((l, i) => ({ l, i, n: nombre(i) }))
      .filter((x) => x.n > 0 && mots.every((m) => normaliser(`${x.l.nom} ${x.l.nom_fr ?? ''} ${ou(x.l)}`).includes(m)))
      .sort((a, b) => b.n - a.n || nomLieuLivraison(a.l).localeCompare(nomLieuLivraison(b.l), 'fr'));
  });
  const choisi = $derived(p && r.lieu != null && nombre(r.lieu) > 0 ? r.lieu : (lieux[0]?.i ?? null));
  const groupes = $derived(p && choisi != null ? tournees(p, choisi, r.sens, contrats) : []);
  const total = $derived(groupes.reduce((s, g) => s + g.contrats.length, 0));
  const nomLieu = (i: number) => {
    const l = p!.lieux[i], precis = precision(l);
    return nomLieuLivraison(l) + (precis ? ` (${precis})` : '');
  };
  /** Ce qui attend à l'autre bout : un lieu nommé, un tirage, ou plusieurs arrêts. */
  function bout(g: Tournee): string {
    if (g.autre_sur) return nomLieu(g.autres[0]);
    const [min, max] = g.arrets_autres;
    return `${max === 1 ? 'un lieu' : `${min === max ? '' : `${min} à `}${max} arrêts`} parmi ${g.autres.length}${max === 1 ? '' : ' lieux'}`;
  }
  let fiche = $state<HTMLElement | null>(null);
  $effect(() => { void choisi; void r.sens; if (fiche) fiche.scrollTop = 0; });
  const autreBout = $derived(r.sens === 'depart' ? 'Livraison' : 'Retrait');
</script>

{#if p}
  <div class="deux">
    <section class="c-plaque gauche" aria-label="Choix du lieu">
      <Onglets nom="Sens" choix={[{ id: 'depart', nom: 'Je pars de' }, { id: 'arrivee', nom: 'Je vais à' }]} actif={r.sens} onchoisir={(id: string) => (r.sens = id as Sens)} />
      <input type="search" placeholder="Une station, un avant-poste, une lune…" aria-label="Chercher un lieu" bind:value={r.recherche} oninput={() => (r.lieu = null)} />
      <ListeDeroulante bind:value={r.rang} choix={choixRangs} nom="Rang de transporteur" />
      <p class="c-legende compte" role="status">{lieux.length} lieu{lieux.length > 1 ? 'x' : ''}</p>
      <ul class="liste">
        {#each lieux as x (x.i)}
          <li>
            <button type="button" class={{ ligne: true, choisie: x.i === choisi }} aria-current={x.i === choisi} onclick={() => (r.lieu = x.i)}>
              <span class="noms"><b>{nomLieuLivraison(x.l)}</b><small>{ou(x.l)}</small></span>
              <span class="c-n3">{x.n}</span>
            </button>
          </li>
        {:else}
          <li class="c-vide rien">{r.recherche.trim() ? `Aucun lieu de fret ne correspond à « ${r.recherche.trim()} ».` : 'Aucun contrat de transport à ce rang.'}</li>
        {/each}
      </ul>
    </section>

    <div class="fiche" bind:this={fiche}>
      {#if choisi != null}
        <header>
          <h2>{nomLieu(choisi)}</h2>
          <p class="c-legende">
            {ou(p.lieux[choisi])} · {total} contrat{total > 1 ? 's' : ''} {r.sens === 'depart' ? 'peuvent y retirer du fret' : 'peuvent y livrer'}, en {groupes.length} groupe{groupes.length > 1 ? 's' : ''}.
            Les contrats d'un même groupe ont les mêmes lieux possibles à l'autre bout.
          </p>
        </header>
        {#each groupes as g (g.autres.join(',') + g.sur)}
          {const lignes = $derived(replier(g.contrats))}
          <Tuile etiquette={`${autreBout} : ${bout(g)}`} icone="lieu" note={`${g.contrats.length} contrat${g.contrats.length > 1 ? 's' : ''}`}>
            <div class="mots">
              <span class={['c-mot', g.sur ? 'c-ton-ok' : 'c-ton-attention']}>{g.sur ? (r.sens === 'depart' ? 'Retrait toujours ici' : 'Livraison toujours ici') : 'Ici ou ailleurs, selon l\'offre'}</span>
              {#if g.autre_sur}<span class="c-mot c-ton-ok">Autre bout connu</span>{/if}
            </div>
            {#if !g.autre_sur}
              <p class="autres">{#each g.autres as i, n (i)}{n ? ', ' : ''}<button type="button" class="lien" onclick={() => (r.lieu = i)}>{nomLieu(i)}</button>{/each}</p>
            {/if}
            <table class="c-tableau">
              <colgroup><col style="width: 30%" /><col style="width: 18%" /><col /><col style="width: 96px" /><col style="width: 118px" /><col style="width: 88px" /></colgroup>
              <thead><tr><th>Contrat</th><th>Donneur</th><th>Fret</th><th class="nombre">Volume</th><th class="nombre">Caisse max</th><th class="nombre">Arrêts</th></tr></thead>
              <tbody>
                {#each lignes as l (l.ids[0])}
                  <tr>
                    <td>{l.titre}{#if l.ids.length > 1}<span class="doux fois">× {l.ids.length}</span>{/if}</td>
                    <td class="doux">{l.donneur ?? '—'}</td>
                    <td class="doux">{l.marchandises.slice(0, 4).map(nomMarchandise).join(', ')}{l.marchandises.length > 4 ? ` et ${l.marchandises.length - 4} autre${l.marchandises.length > 5 ? 's' : ''}` : ''}{l.marchandises.length ? '' : '—'}</td>
                    <td class="nombre">{l.scu_total ? `${l.scu_total} SCU` : '—'}</td>
                    <td class="nombre">{l.scu_max_caisse ? `${l.scu_max_caisse} SCU` : '—'}</td>
                    <td class="nombre">{l.arrets}</td>
                  </tr>
                {/each}
              </tbody>
            </table>
          </Tuile>
        {/each}
      {:else}
        <p class="c-vide">Aucun lieu à montrer : change la recherche ou le rang.</p>
      {/if}
      <p class="c-legende">
        Lieux possibles d'après les fichiers du jeu {p.version_jeu}. Le serveur tire le vrai trajet quand il propose le contrat, et fixe la paie : ni l'un ni l'autre n'est dans les fichiers.
        Les titres et les rangs sont ceux du jeu. « × 3 » : trois contrats qui se présentent pareil, avec une autre marchandise ou d'autres lieux possibles. Volume « — » : le contrat ne le fixe pas dans les fichiers.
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
  .c-tableau { table-layout: fixed; }
  th { white-space: nowrap; }
  .fois { margin-left: 8px; white-space: nowrap; }
  .doux { color: var(--c-texte-doux); }
  .lien { display: inline; padding: 0; min-height: 0; height: auto; background: none; box-shadow: none; color: var(--c-accent); font-weight: 500; font-size: inherit; }
  .lien:hover { text-decoration: underline; background: none; box-shadow: none; }
</style>
