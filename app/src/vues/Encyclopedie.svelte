<script lang="ts">
  // « Encyclopédie » : une seule barre de recherche pour tout le jeu (objets, vaisseaux, matériaux, lieux,
  // contrats, plans), en français ou en anglais. La liste à gauche, la fiche à droite : ce que c'est,
  // où l'acheter ou le louer (prix UEX), où le ramasser (tables de butin) ou le miner (gisements).
  // Lecture seule : rien n'est envoyé au jeu, et seule la demande de prix à UEX sort du PC.
  import { onMount } from 'svelte';
  import { Icone, Onglets, Tuile } from '@copilote/ui';
  import { chercher, lireFiche, normaliser, ouTrouver, type Fiche, type GenreFiche, type Trouvaille } from '@copilote/encyclopedie';
  import { chargerEncyclopedie, chargerPrix, lIndex, prix, vue } from '../lib/encyclopedie.svelte';
  import VueLivraisons from '../encyclopedie/VueLivraisons.svelte';

  let message = $state('');
  let limite = $state(80);
  let champ = $state<HTMLInputElement | null>(null);

  onMount(() => {
    chargerEncyclopedie()
      .then(() => chargerPrix())
      .catch((e) => (message = `Données illisibles : ${e}`));
    champ?.focus();
  });

  // La saisie est immédiate, le calcul attend une courte pause : une recherche floue coûte cher.
  let cherchee = $state(vue.recherche);
  $effect(() => {
    const texte = vue.recherche;
    const t = setTimeout(() => (cherchee = texte), texte.trim() ? 120 : 0);
    return () => clearTimeout(t);
  });

  const index = $derived(lIndex());
  const GENRES: { id: GenreFiche | ''; nom: string }[] = [
    { id: '', nom: 'Tout' }, { id: 'objet', nom: 'Objets' }, { id: 'vaisseau', nom: 'Vaisseaux' }, { id: 'materiau', nom: 'Matériaux' },
    { id: 'lieu', nom: 'Lieux' }, { id: 'contrat', nom: 'Contrats' }, { id: 'plan', nom: 'Plans' },
  ];
  const MOT: Record<GenreFiche, string> = { objet: 'Objet', vaisseau: 'Vaisseau', materiau: 'Matériau', lieu: 'Lieu', contrat: 'Contrat', plan: 'Plan' };
  const EXEMPLES = ['ouratite', 'cutlass black', 'casque', 'fusil de précision', 'Daymar', 'medpen'];

  const collator = new Intl.Collator('fr');
  const liste = $derived.by((): Fiche[] => {
    if (!index) return [];
    const genres = vue.genre ? [vue.genre] : undefined;
    if (cherchee.trim()) return chercher(index, cherchee, { genres, max: 400 }).map((r) => r.fiche);
    // Sans recherche : on feuillette le genre choisi, par ordre alphabétique.
    return vue.genre ? index.fiches.filter((f) => f.genre === vue.genre).sort((a, b) => collator.compare(a.nom_fr ?? a.nom, b.nom_fr ?? b.nom)) : [];
  });
  $effect(() => { void cherchee; void vue.genre; limite = 80; });

  const fiche = $derived(index ? (index.parId.get(vue.choisie ?? '')?.fiche ?? liste[0] ?? null) : null);
  const detail = $derived.by(() => { void prix.revision; return index && fiche ? lireFiche(index, fiche.id, { complet: true }) : null; });
  const ou = $derived.by((): Trouvaille[] => { void prix.revision; return index && fiche ? ouTrouver(index, fiche.id) : []; });
  const achats = $derived(ou.filter((t) => t.genre === 'boutique' && t.prix));
  const locations = $derived(ou.filter((t) => t.genre === 'boutique' && t.prix_location).sort((a, b) => a.prix_location! - b.prix_location!));
  const butin = $derived(ou.filter((t) => t.genre === 'butin'));
  const gisements = $derived(ou.filter((t) => t.genre === 'gisement'));
  const modes = $derived([...new Set(gisements.map((g) => g.detail ?? ''))]);
  const achetable = $derived(fiche?.genre === 'objet' || fiche?.genre === 'vaisseau');
  let toutButin = $state(false);
  let toutAchat = $state(false);
  $effect(() => { void fiche?.id; toutButin = false; toutAchat = false; });

  const aUEC = (n: number) => `${Math.round(n).toLocaleString('fr-FR')} aUEC`;
  const pct = (n: number | undefined) => (n == null ? '' : `${n.toLocaleString('fr-FR')} %`);
  const jour = (iso: string | number | null | undefined) => (iso ? new Date(iso).toLocaleDateString('fr-FR') : '');
  const nomDe = (f: Fiche) => f.nom_fr ?? f.nom;
  /** Le nom anglais, quand il diffère du français affiché. */
  const autreNom = (f: Fiche) => (f.nom_fr && normaliser(f.nom_fr) !== normaliser(f.nom) ? `${f.nom} · ` : '');
  const existe = (id: string) => !!index?.parId.has(id);
  function ouvrir(id: string) { vue.choisie = id; }
  function essayer(mot: string) { vue.recherche = mot; vue.choisie = null; champ?.focus(); }

  type Paires = Record<string, string | number>;
  const caracteristiques = $derived((detail?.caracteristiques ?? null) as Paires | null);
  const gisementsLieu = $derived((detail?.gisements ?? null) as Record<string, { materiau: string; id: string; part_pct: number }[]> | null);
  const faits = $derived.by((): [string, string][] => {
    if (!detail) return [];
    const d = detail as Record<string, unknown>;
    const l: [string, unknown][] = [
      ['Fabricant', d.fabricant], ['Taille', d.taille], ['Grade', d.grade], ['Équipage', d.equipage], ['Rôle', d.role], ['Métier', d.metier === d.role ? null : d.metier],
      ['Dimensions', Array.isArray(d.dimensions_m) ? `${(d.dimensions_m as number[]).map((n) => n.toLocaleString('fr-FR')).join(' × ')} m` : null],
      ['Type', d.type], ['Système', d.systeme], ['Rareté', d.rarete], ['Récolte', Array.isArray(d.recolte) ? (d.recolte as string[]).join(', ') : null],
      ['Donné par', d.faction], ['Systèmes', Array.isArray(d.systemes) ? (d.systemes as string[]).join(', ') : null],
      ['Fabrication', d.duree_s ? `${d.duree_s} s` : null], ['Niveau de crime maximum', d.crimestat_max],
    ];
    return l.filter(([, v]) => v != null && v !== '').map(([k, v]) => [k, String(v)]);
  });
</script>

<div class="ecran">
  <header>
    <h1>Encyclopédie</h1>
    <Onglets nom="Vue" choix={[{ id: 'fiches', nom: 'Recherche' }, { id: 'livraisons', nom: 'Livraisons' }]} actif={vue.mode} onchoisir={(id: string) => (vue.mode = id as 'fiches' | 'livraisons')} />
    {#if vue.mode === 'fiches'}<Onglets nom="Genre de fiche" choix={GENRES} actif={vue.genre} onchoisir={(id: string) => { vue.genre = id as GenreFiche | ''; vue.choisie = null; }} />{/if}
    <div class="droite">
      {#if vue.mode === 'fiches'}
      <span class="c-legende" role="status">
        {#if prix.etat === 'chargement'}Demande des prix à UEX…
        {:else if prix.message}{prix.message}
        {:else if prix.etat === 'pret'}{prix.nombre.toLocaleString('fr-FR')} prix UEX, demandés le {jour(prix.demande_le)}{/if}
      </span>
      <button type="button" class="petit" onclick={() => chargerPrix(true)} disabled={prix.etat === 'chargement' || !index} title="Redemande les prix des boutiques à UEX">Actualiser les prix</button>
      {/if}
    </div>
  </header>

  {#if vue.mode === 'livraisons'}
    <VueLivraisons />
  {:else if index}
    <div class="deux">
      <section class="c-plaque gauche" aria-label="Recherche">
        <input type="search" bind:this={champ} placeholder="Un objet, un vaisseau, un minerai, un lieu…" aria-label="Chercher dans l'encyclopédie"
          bind:value={vue.recherche} oninput={() => (vue.choisie = null)} />
        {#if cherchee.trim() || vue.genre}
          <p class="c-legende compte" role="status">{liste.length >= 400 ? 'Plus de 400 fiches, précise ta recherche' : `${liste.length.toLocaleString('fr-FR')} fiche${liste.length > 1 ? 's' : ''}`}</p>
        {/if}
        <ul class="liste">
          {#each liste.slice(0, limite) as f (f.id)}
            <li>
              <button type="button" class={{ ligne: true, choisie: f.id === fiche?.id }} aria-current={f.id === fiche?.id} onclick={() => ouvrir(f.id)}>
                <span class="noms"><b>{nomDe(f)}</b><small>{autreNom(f)}{f.sous_titre}</small></span>
                {#if !vue.genre}<span class="c-mot">{MOT[f.genre]}</span>{/if}
              </button>
            </li>
          {:else}
            {#if cherchee.trim()}
              <li class="c-vide rien">Rien ne correspond à « {cherchee.trim()} ». Essaie un autre mot, en français ou en anglais.</li>
            {:else}
              <li class="rien">
                <p class="c-vide">Tape un nom, en français ou en anglais. Par exemple :</p>
                <div class="exemples">{#each EXEMPLES as mot (mot)}<button type="button" class="petit" onclick={() => essayer(mot)}>{mot}</button>{/each}</div>
              </li>
            {/if}
          {/each}
          {#if liste.length > limite}<li><button type="button" class="petit plus" onclick={() => (limite += 200)}>Afficher la suite</button></li>{/if}
        </ul>
      </section>

      {#if fiche && detail}
        <article class="fiche" aria-label={nomDe(fiche)}>
          <header>
            <div>
              <h2>{nomDe(fiche)}</h2>
              <p class="c-legende">{autreNom(fiche)}{fiche.sous_titre}</p>
            </div>
            <span class="c-etiq">{MOT[fiche.genre]}</span>
          </header>

          <div class="tuiles">
            <div class="colonne">
              {#if achetable}
                <Tuile etiquette="Où l'acheter" icone="solde" note={achats.length ? `à partir de ${aUEC(achats[0].prix!)}` : null}>
                  {#if achats.length}
                    <table class="c-tableau">
                      <thead><tr><th>Boutique</th><th>Lieu</th><th class="nombre">Prix</th></tr></thead>
                      <tbody>
                        {#each achats.slice(0, toutAchat ? 999 : 8) as t, i (i)}
                          <tr><td>{t.nom}</td><td class="doux">{t.detail}</td><td class="nombre">{aUEC(t.prix!)}</td></tr>
                        {/each}
                      </tbody>
                    </table>
                    {#if achats.length > 8 && !toutAchat}<button type="button" class="petit suite" onclick={() => (toutAchat = true)}>Les {achats.length} boutiques</button>{/if}
                    <p class="c-legende">Prix relevés par les joueurs sur UEX{achats[0].lu_le ? `, dernier relevé le ${jour(achats[0].lu_le)}` : ''}. Ils peuvent avoir changé.</p>
                  {:else if prix.etat === 'chargement'}<p class="c-vide">Demande des prix à UEX…</p>
                  {:else if prix.etat === 'erreur' || prix.etat === 'aucun'}<p class="c-vide">Les prix viennent de UEX, pas des fichiers du jeu, et UEX ne répond pas pour l'instant.</p>
                  {:else}<p class="c-vide">{fiche.genre === 'vaisseau' ? 'Aucun vendeur en jeu connu de UEX.' : 'Aucune boutique connue de UEX ne le vend. Il se gagne, se fabrique ou se ramasse peut-être.'}</p>{/if}
                </Tuile>
                {#if locations.length}
                  <Tuile etiquette="Où le louer" icone="horloge" note={`à partir de ${aUEC(locations[0].prix_location!)} par jour`}>
                    <table class="c-tableau">
                      <thead><tr><th>Loueur</th><th>Lieu</th><th class="nombre">Un jour</th></tr></thead>
                      <tbody>{#each locations.slice(0, 10) as t, i (i)}<tr><td>{t.nom}</td><td class="doux">{t.detail?.replace(/^location · /, '')}</td><td class="nombre">{aUEC(t.prix_location!)}</td></tr>{/each}</tbody>
                    </table>
                  </Tuile>
                {/if}
              {/if}

              {#if butin.length}
                <Tuile etiquette="Où le ramasser" icone="lieu" note={`${butin.length} source${butin.length > 1 ? 's' : ''}`}>
                  <table class="c-tableau">
                    <thead><tr><th>Caisse ou adversaire</th><th class="nombre">Chance par tirage</th></tr></thead>
                    <tbody>{#each butin.slice(0, toutButin ? 999 : 8) as t, i (i)}<tr><td>{t.nom}</td><td class="nombre">{pct(t.chance_pct)}</td></tr>{/each}</tbody>
                  </table>
                  {#if butin.length > 8 && !toutButin}<button type="button" class="petit suite" onclick={() => (toutButin = true)}>Les {butin.length} sources</button>{/if}
                  <p class="c-legende">Chance estimée d'après les tables de butin du jeu. Le jeu ne nomme pas ses tables et les fichiers ne disent pas dans quel lieu précis chacune sert.</p>
                </Tuile>
              {/if}

              {#if fiche.genre === 'materiau'}
                {#each modes as mode (mode)}
                  <Tuile etiquette={`Où le trouver ${mode}`} icone="minage">
                    <table class="c-tableau">
                      <thead><tr><th>Astre ou champ</th><th class="nombre">Part des gisements</th></tr></thead>
                      <tbody>
                        {#each gisements.filter((g) => g.detail === mode) as t, i (i)}
                          <tr>
                            <td>{#if existe(t.lieuId)}<button type="button" class="lien" onclick={() => ouvrir(t.lieuId)}>{t.nom}</button>{:else}{t.nom}{/if}</td>
                            <td class="nombre">{pct(t.chance_pct)}</td>
                          </tr>
                        {/each}
                      </tbody>
                    </table>
                  </Tuile>
                {:else}
                  <Tuile etiquette="Où le trouver" icone="minage"><p class="c-vide">Aucun gisement connu dans les fichiers du jeu.</p></Tuile>
                {/each}
                <p class="c-legende">La part dit combien de gisements de ce mode, sur cet astre, sont de ce matériau. Elle ne dit ni la densité ni l'endroit.</p>
              {/if}

              {#if gisementsLieu}
                <Tuile etiquette="Ce qu'on y récolte" icone="minage">
                  {#each Object.entries(gisementsLieu) as [mode, parts] (mode)}
                    <h3>{mode}</h3>
                    <ul class="parts">
                      {#each parts as p, i (i)}
                        <li><button type="button" class="lien" onclick={() => ouvrir(p.id)}>{p.materiau}</button><b>{pct(p.part_pct)}</b></li>
                      {/each}
                    </ul>
                  {/each}
                </Tuile>
              {/if}

              {#if Array.isArray(detail.recompenses)}
                <Tuile etiquette="Récompenses" icone="contrat">
                  <ul class="simple">{#each detail.recompenses as r, i (i)}<li>{r}</li>{/each}</ul>
                  <p class="c-legende">{detail.remarque}</p>
                </Tuile>
              {/if}
              {#if Array.isArray(detail.recette)}
                <Tuile etiquette="Recette" icone="plan">
                  <ul class="simple">{#each detail.recette as r, i (i)}<li>{r}</li>{/each}</ul>
                  <p class="c-legende">Le détail (contrats qui donnent le plan, effet de la qualité) est dans l'écran Plans.</p>
                </Tuile>
              {/if}
              {#if Array.isArray(detail.astres)}
                <Tuile etiquette="Où il est proposé" icone="lieu"><p>{(detail.astres as string[]).join(', ')}</p></Tuile>
              {/if}
            </div>

            <div class="colonne">
              {#if faits.length || caracteristiques}
                <Tuile etiquette="En bref" icone="journal">
                  <dl>
                    {#each faits as [k, v] (k)}<div><dt>{k}</dt><dd>{v}</dd></div>{/each}
                    {#each Object.entries(caracteristiques ?? {}) as [k, v] (k)}<div><dt>{k}</dt><dd>{v}</dd></div>{/each}
                  </dl>
                </Tuile>
              {/if}
              {#if typeof detail.description === 'string'}
                <Tuile etiquette="Description du jeu" icone="traduction"><p class="description">{detail.description}</p></Tuile>
              {/if}
              {#if Array.isArray(detail.services) && detail.services.length}
                <Tuile etiquette="Services" icone="reglages"><div class="etiquettes">{#each detail.services as s (s)}<span class="c-etiq">{s}</span>{/each}</div></Tuile>
              {/if}
            </div>
          </div>
        </article>
      {:else}
        <div class="fiche accueil">
          <Icone nom="carte" />
          <p>Cherche n'importe quoi du jeu : où acheter ou louer un vaisseau, une arme ou une armure, où ramasser un objet, sur quelle lune miner un minerai.</p>
        </div>
      {/if}
    </div>
    <footer class="c-legende">
      Fichiers du jeu {index.version_jeu}{index.sources.catalogue ? `, lus le ${jour(index.sources.catalogue.lu_le)}` : ''} : {index.fiches.length.toLocaleString('fr-FR')} fiches. Les prix et les boutiques ne sont pas dans les fichiers du jeu, ils viennent de UEX. App non officielle.
    </footer>
  {:else if message}<p class="c-vide" role="alert">{message}</p>
  {:else}<p class="c-vide">Lecture de l'encyclopédie…</p>{/if}
</div>

<style>
  .ecran { height: calc(100 * var(--vh, 1vh) - 40px); display: flex; flex-direction: column; gap: var(--e-3); }
  .ecran > header { display: flex; align-items: center; gap: var(--e-5); flex-wrap: wrap; }
  h1 { margin: 0; }
  .droite { margin-left: auto; display: flex; align-items: center; gap: var(--e-3); }
  .deux { flex: 1; min-height: 0; display: grid; grid-template-columns: minmax(300px, 400px) minmax(0, 1fr); gap: var(--e-4); }
  .gauche { display: flex; flex-direction: column; gap: var(--e-2); min-height: 0; padding: 14px; }
  .compte { margin: 2px 0 0; }
  .liste { flex: 1; min-height: 0; overflow: auto; list-style: none; margin: 0 -14px -14px; padding: 0 8px 8px; border-top: 1px solid var(--c-trait); }
  .ligne { display: flex; align-items: center; gap: var(--e-2); width: 100%; min-height: 50px; padding: 6px 10px; background: none; box-shadow: none; text-align: left; font-weight: 400; }
  .ligne:hover { background: var(--c-voile); box-shadow: none; }
  .ligne.choisie { background: var(--c-accent-fond); box-shadow: inset 2px 0 0 var(--c-accent); }
  .noms { flex: 1; min-width: 0; display: flex; flex-direction: column; }
  .noms b { font-weight: 550; font-size: var(--t-petit); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .noms small { font-size: var(--t-mini); color: var(--c-texte-doux); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .rien { padding: var(--e-4) 10px; }
  .exemples { display: flex; flex-wrap: wrap; gap: 6px; margin-top: var(--e-2); }
  .plus { margin: var(--e-2) 10px; }
  .fiche { container-type: inline-size; min-width: 0; min-height: 0; overflow: auto; display: flex; flex-direction: column; gap: var(--e-3); }
  .fiche > header { display: flex; align-items: flex-start; justify-content: space-between; gap: var(--e-4); }
  .accueil { align-items: center; justify-content: center; text-align: center; color: var(--c-texte-doux); }
  .accueil p { max-width: 46ch; }
  .accueil :global(svg) { width: 40px; height: 40px; color: var(--c-accent); }
  h2 { margin: 0 0 4px; font-size: var(--t-ecran); }
  h3 { margin: var(--e-2) 0 2px; font-size: var(--t-mini); font-weight: 600; letter-spacing: var(--capitales); text-transform: uppercase; color: var(--c-texte-doux); }
  h3:first-child { margin-top: 0; }
  p { margin: 0; }
  .tuiles { display: grid; grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr); gap: var(--e-3); align-items: start; }
  .colonne { display: flex; flex-direction: column; gap: var(--e-3); min-width: 0; }
  .colonne:empty { display: none; }
  .doux { color: var(--c-texte-doux); }
  .suite { margin-top: var(--e-2); }
  .c-tableau + .c-legende, .suite + .c-legende, .simple + .c-legende { margin-top: var(--e-2); }
  .lien { padding: 0; min-height: 0; height: auto; background: none; box-shadow: none; color: var(--c-accent); font-weight: 500; font-size: inherit; text-align: left; }
  .lien:hover { text-decoration: underline; background: none; box-shadow: none; }
  .parts, .simple { list-style: none; margin: 0; padding: 0; }
  .parts li { display: flex; justify-content: space-between; gap: var(--e-3); padding: 4px 0; font-size: var(--t-petit); }
  .parts b { font-weight: 600; font-variant-numeric: tabular-nums; color: var(--c-texte-fort); }
  .simple li { padding: 4px 0; font-size: var(--t-petit); }
  dl { margin: 0; }
  dl div { display: flex; justify-content: space-between; gap: var(--e-3); padding: 5px 0; font-size: var(--t-petit); }
  dt { color: var(--c-texte-doux); }
  dd { margin: 0; text-align: right; color: var(--c-texte-fort); font-weight: 550; }
  .description { font-size: var(--t-petit); white-space: pre-line; line-height: 1.5; }
  .etiquettes { display: flex; flex-wrap: wrap; gap: 6px; }
  footer { flex: none; }
  @container (max-width: 760px) { .tuiles { grid-template-columns: 1fr; } }
</style>
