<script lang="ts">
  // La recherche du Copilote (Ctrl+K) : fiches et réponses toutes faites, calculées sur ce PC
  // sans rien dépenser. L'IA n'est appelée que sur un clic, avec son coût affiché avant et après.
  import { onMount } from 'svelte';
  import { openUrl } from '@tauri-apps/plugin-opener';
  import {
    aplatir, coutEstime, coutLisible, coutMaximal, distanceLisible, EXEMPLES, MODELES, NOMS_GENRES, repondre,
    type Cible, type Fiche, type Reponse, type Trouvee,
  } from '@copilote/assistant';
  import { annuler, chargerIa, dejaRepondu, demander, ia, preparer, rafraichir, type Gardee, type Pret } from '../lib/assistant.svelte';
  import { demanderFiche } from '../lib/demande.svelte';
  import { ouvrirFiche as ouvrirDansEncyclopedie } from '../lib/encyclopedie.svelte';
  import { disponible } from '../lib/navigation.svelte';
  import { etat } from '../lib/etat.svelte';

  let { onaller }: { onaller: (module: string) => void } = $props();

  let ouvert = $state(false);
  let texte = $state('');
  let pret = $state.raw<Pret | null>(null);
  let echec = $state('');
  let choisi = $state(0);
  let champ: HTMLInputElement | undefined = $state();
  /** Change quand le lieu ou les touches ont été relus : refait la réponse. */
  let version = $state(0);

  // ---- réponses de l'IA
  let reponseIa = $state.raw<Gardee | null>(null);
  let questionIa = $state('');
  let deMemoire = $state(false);
  let erreurIa = $state('');
  /** Les échanges de la conversation en cours, pour les questions de suivi. */
  let fil: { question: string; reponse: string }[] = $state([]);

  const question = $derived(texte.trim());
  /** Ce qui est cherché : la saisie, après une courte pause (une recherche floue coûte cher). */
  let cherchee = $state('');
  $effect(() => {
    const q = question;
    const t = setTimeout(() => (cherchee = q), q ? 120 : 0);
    return () => clearTimeout(t);
  });
  const fiches: Trouvee[] = $derived(pret && cherchee.length >= 2 ? pret.source.chercher(cherchee, { max: 8 }) : []);
  const reponse: Reponse | null = $derived.by(() => {
    void version;
    if (!pret || cherchee.length < 3) return null;
    try {
      return repondre(cherchee, pret.contexte, pret.source);
    } catch (e) {
      console.error(e);
      return null;
    }
  });
  const fiche = $derived(fiches[Math.min(choisi, fiches.length - 1)]?.fiche ?? null);
  const detail = $derived(fiche && pret ? pret.source.lire(fiche.id) : null);
  const reglages = $derived(ia.vue?.reglages ?? null);
  const plafondAtteint = $derived(!!ia.vue && ia.vue.resteUsd <= 0);
  /** Une vraie question (plusieurs mots) : c'est là que l'IA peut aider. */
  const pourIa = $derived(question.split(/\s+/).length >= 2 && question.length >= 8);

  export async function ouvrir() {
    ouvert = true;
    queueMicrotask(() => champ?.select());
    void chargerIa();
    try {
      pret ??= await preparer();
      await rafraichir(pret, true);
      version++;
    } catch (e) {
      console.error(e);
      echec = 'Les données du patch n\'ont pas pu être chargées.';
    }
  }
  export function fermer() { ouvert = false; }
  export const estOuverte = () => ouvert;
  /** Ouvre la palette, ou la ferme si elle est ouverte (Ctrl+K, bouton du menu). */
  export function basculer() { if (ouvert) fermer(); else void ouvrir(); }

  onMount(() => {
    const touche = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        basculer();
      }
    };
    window.addEventListener('keydown', touche);
    return () => window.removeEventListener('keydown', touche);
  });

  $effect(() => {
    void cherchee;
    choisi = 0;
  });
  // Le lieu du joueur change pendant que la palette est ouverte : les distances suivent.
  $effect(() => {
    void etat.lieu?.chemin.join('/');
    if (ouvert && pret) void rafraichir(pret).then(() => version++);
  });

  const MODULES_DES_GENRES: Partial<Record<Fiche['genre'], string>> = { lieu: 'carte', plan: 'plans', contrat: 'plans', commande: 'commandes', materiau: 'encyclopedie', objet: 'encyclopedie', vaisseau: 'encyclopedie' };
  /** L'écran qui montre ce genre de fiche, s'il est affiché chez ce joueur (sans stick, pas d'écran Commandes). */
  const moduleDe = (g: Fiche['genre']) => { const m = MODULES_DES_GENRES[g]; return m && disponible(m) ? m : undefined; };
  const NOMS_MODULES: Record<string, string> = { carte: 'la Carte', plans: 'Plans', commandes: 'Commandes', minage: 'Minage', encyclopedie: 'l\'encyclopédie' };

  /** Ouvre l'écran qui montre la fiche, sur cette fiche. */
  function aller(cible: Cible | { module: string; fiche?: string }) {
    if (cible.fiche) {
      if (cible.module === 'encyclopedie') ouvrirDansEncyclopedie(cible.fiche);
      else demanderFiche(cible.module, cible.fiche);
    }
    onaller(cible.module);
    fermer();
  }
  function ouvrirFiche(f: Fiche) {
    const module = moduleDe(f.genre);
    if (module) aller({ module, fiche: f.id });
  }

  /** Où que soit le focus dans la palette ; l'écran dessous ne doit pas recevoir cette touche. */
  function echap(e: KeyboardEvent) {
    if (e.key !== 'Escape') return;
    e.preventDefault();
    e.stopPropagation();
    if (ia.enCours) void annuler(); else fermer();
  }
  function clavier(e: KeyboardEvent) {
    if (e.key === 'ArrowDown' && fiches.length) {
      e.preventDefault();
      choisi = (choisi + 1) % fiches.length;
    } else if (e.key === 'ArrowUp' && fiches.length) {
      e.preventDefault();
      choisi = (choisi - 1 + fiches.length) % fiches.length;
    } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      void poser();
    } else if (e.key === 'Enter') {
      // Entrée avant la fin de la pause : chercher ce qui est écrit, pas ouvrir la fiche d'avant.
      if (cherchee !== question) { cherchee = question; choisi = 0; }
      if (!fiche) return;
      e.preventDefault();
      ouvrirFiche(fiche);
    }
  }

  const ceQuiPart = $derived(`Envoie à Claude, avec ta clé : ta question${reponseIa && !deMemoire && questionIa !== question ? ' et les échanges qui la précèdent' : ''}, les fiches du jeu que l'IA consulte${reglages?.web ? ' et, si elle cherche sur le web, les pages des sites autorisés' : ''}. Ne partent pas : ta position, ton vaisseau, ton solde, ton pseudo, tes touches, tes rangs et Game.log.`);

  /** Le seul endroit qui dépense : un clic sur « Demander à l'IA » (ou Ctrl+Entrée). */
  async function poser(refaire = false) {
    if (!pret || !reglages || !ia.vue?.cle || ia.enCours || !pourIa || plafondAtteint) return;
    const q = question;
    const suite = reponseIa && !deMemoire && questionIa !== q ? fil : [];
    erreurIa = '';
    if (!refaire && !suite.length) {
      const garde = dejaRepondu(q, pret);
      if (garde) {
        reponseIa = garde; questionIa = q; deMemoire = true; fil = [];
        return;
      }
    }
    try {
      const r = await demander(q, pret, suite);
      reponseIa = r; questionIa = q; deMemoire = false;
      fil = [...suite, { question: q, reponse: r.texte }].slice(-4);
    } catch (e) {
      erreurIa = typeof e === 'string' ? e : e instanceof Error ? e.message : String(e);
      // Une question arrêtée ou en erreur peut avoir été facturée : relire la dépense du mois.
      void chargerIa();
    }
  }
  function nouvelleQuestion() {
    reponseIa = null; questionIa = ''; fil = []; erreurIa = '';
    texte = '';
    champ?.focus();
  }

  // ---- mise en forme

  /** Le texte de Claude : des paragraphes, des tirets, du gras. Rien n'est interprété comme du HTML. */
  function blocs(t: string): { liste: boolean; lignes: { gras: boolean; texte: string }[][] }[] {
    const sortie: { liste: boolean; lignes: { gras: boolean; texte: string }[][] }[] = [];
    for (const brut of t.split('\n')) {
      const ligne = brut.trim();
      if (!ligne) continue;
      const puce = /^[-•*]\s+/.test(ligne);
      const morceaux = ligne.replace(/^[-•*]\s+/, '').replace(/^#+\s*/, '').split('**').map((texte, i) => ({ gras: i % 2 === 1, texte })).filter((m) => m.texte);
      const dernier = sortie.at(-1);
      if (puce && dernier?.liste) dernier.lignes.push(morceaux); else sortie.push({ liste: puce, lignes: [morceaux] });
    }
    return sortie;
  }

  const LIBELLES: Record<string, string> = {
    ou: 'Où', systeme: 'Système', au_sol: 'Au sol', services_du_jeu: 'Services (noms du jeu)', ou_trouver: 'Où en trouver', recolte: 'Récolte',
    rarete: 'Rareté', recette: 'Recette', contrats_qui_le_donnent: 'Contrats qui le donnent', touche_par_defaut: 'Touche par défaut',
    tes_touches: 'Tes touches', nom_en: 'Nom anglais', nom_fr: 'Nom français', non_attribuee: 'Sans touche', donnees: 'Origine',
    chance_pct: 'Chance', part_pct: 'Part', distance_km: 'Distance', scu: 'SCU', quantite: '×',
    equipage: 'Équipage', role: 'Rôle', metier: 'Métier', dimensions_m: 'Dimensions', caracteristiques: 'Caractéristiques', recompenses: 'Récompenses',
    crimestat_max: 'Niveau de crime maximum', duree_s: 'Fabrication', ou_trouver_autres: 'Autres endroits', prix_source: 'Prix', remarque_butin: 'Butin', faction: 'Donné par',
  };
  const libelle = (cle: string) => LIBELLES[cle] ?? cle.charAt(0).toUpperCase() + cle.slice(1).replace(/_/g, ' ');
  const nombre = (n: number) => n.toLocaleString('fr-FR', { maximumFractionDigits: 2 });
  /** Une valeur de fiche en une ligne lisible. */
  function enTexte(v: unknown): string {
    if (v === null || v === undefined || v === '') return '';
    if (typeof v === 'number') return nombre(v);
    if (typeof v === 'boolean') return v ? 'oui' : 'non';
    if (typeof v === 'string') return /^[a-z]+:[\w/.-]+$/.test(v) ? '' : v;
    if (Array.isArray(v)) return v.map(enTexte).filter(Boolean).join(', ');
    return Object.entries(v as Record<string, unknown>).map(([k, x], i) => {
      const t = enTexte(x);
      if (!t) return '';
      if (i === 0 || typeof x === 'string' && !(k in LIBELLES)) return t;
      if (k === 'options' || k === 'ou') return t;
      if (k === 'scu') return `${t} SCU`;
      if (k === 'quantite') return `× ${t}`;
      if (k === 'parmi') return `parmi ${t}`;
      if (k === 'prix') return `${t} aUEC`;
      if (k === 'prix_location') return `${t} aUEC par jour`;
      if (k === 'distance_km') return `à ${distanceLisible(x as number) ?? ''}`;
      if (k.endsWith('_pct')) return `${t} %`;
      return `${libelle(k).toLowerCase()} ${t}`;
    }).filter(Boolean).join(' · ');
  }
  /** Valeur d'une ligne de la fiche : une distance se lit en Gm, Mm ou km. */
  const valeurDe = (cle: string, v: unknown) => (cle.endsWith('_km') && typeof v === 'number' ? distanceLisible(v) ?? ''
    : cle === 'dimensions_m' && Array.isArray(v) ? `${v.map(enTexte).join(' × ')} m`
    : cle === 'duree_s' ? `${enTexte(v)} s` : enTexte(v));
  /** Le nom anglais ne se répète pas quand seule une espace ou une casse le distingue du français. */
  const memeNom = (x: string, y: string) => aplatir(x) === aplatir(y);
  const CACHEES = new Set(['id', 'genre', 'nom', 'description', 'remarque', 'sous_titre', 'categorie', 'source', 'fichier', 'version_jeu', 'lu_le', 'confiance']);
  const champs = $derived(detail ? Object.entries(detail).filter(([k, v]) => !CACHEES.has(k) && enTexte(v) && !(k === 'nom_fr' && v === (fiche?.nom_fr ?? fiche?.nom))) : []);
  const estListe = (v: unknown): v is unknown[] => Array.isArray(v) && v.some((x) => x && typeof x === 'object');
  const dateCourte = (iso: string) => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
</script>

{#if ouvert}
  <div class="voile" role="presentation" onkeydown={echap} onclick={(e) => { if (e.target === e.currentTarget) fermer(); }}>
    <div class="palette" role="dialog" aria-modal="true" aria-label="Recherche et assistant">
      <div class="saisie">
        <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5" /><path d="M16 16l4.5 4.5" /></svg>
        <!-- svelte-ignore a11y_autofocus -->
        <input bind:this={champ} bind:value={texte} onkeydown={clavier} autofocus type="text" spellcheck="false" autocomplete="off"
          placeholder="Un lieu, un minerai, un plan, une touche… ou une question" aria-label="Recherche" />
        <button type="button" class="fermer" onclick={fermer} aria-label="Fermer la recherche"><kbd>Échap</kbd></button>
      </div>

      <div class="corps">
        {#if echec}
          <p class="vide">{echec}</p>
        {:else if !pret}
          <p class="vide">Chargement des données du patch…</p>
        {:else if !question}
          <div class="accueil">
            <p class="c-mot">Essaie par exemple</p>
            <div class="exemples">
              {#each EXEMPLES as e (e)}<button type="button" onclick={() => { texte = e; champ?.focus(); }}>{e}</button>{/each}
            </div>
            <p class="c-mot">Au clavier et à la souris</p>
            <dl class="touches">
              <div><dt><kbd>Ctrl</kbd><kbd>K</kbd></dt><dd>ouvrir cette recherche</dd></div>
              <div><dt><kbd>←</kbd><kbd>→</kbd></dt><dd>onglet voisin</dd></div>
              <div><dt><kbd>Alt</kbd><kbd>←</kbd></dt><dd>écran d'avant</dd></div>
              <div><dt><kbd>↑</kbd><kbd>↓</kbd></dt><dd>ligne voisine d'une liste</dd></div>
              <div><dt><kbd>Alt</kbd><kbd>→</kbd></dt><dd>écran suivant</dd></div>
              <div><dt><kbd>Souris</kbd></dt><dd>ses boutons de côté : écran d'avant, écran suivant</dd></div>
            </dl>
            <p class="doux">La recherche et ces réponses sont calculées sur ton PC à partir des données du jeu {pret.contexte.versionJeu} : elles ne coûtent rien et marchent sans Internet.
              {#if ia.vue?.cle}L'IA ne répond que si tu cliques sur « Demander à l'IA » : partent alors ta question, les fiches du jeu qu'elle consulte{ia.vue.reglages.web ? ' et les pages des sites autorisés' : ''}, jamais ta position, ton vaisseau, ton solde, ton pseudo, tes touches, tes rangs ni Game.log.{:else if ia.vue}Pour les questions plus libres, ajoute ta clé API Claude dans <button type="button" class="lien" onclick={() => aller({ module: 'parametres' })}>Paramètres</button>.{/if}</p>
          </div>
        {:else}
          {#if reponseIa || ia.enCours || erreurIa}
            <section class="ia" aria-live="polite">
              <header>
                <span class="c-mot">Réponse de l'IA</span>
                {#if reponseIa && !ia.enCours}<span class="doux">à « {questionIa} »</span>{/if}
              </header>
              {#if ia.enCours}
                <ol class="etapes">
                  {#each ia.etapes as e, i (i)}<li class={{ fait: i < ia.etapes.length - 1 }}>{e}</li>{:else}<li>Envoie la question</li>{/each}
                </ol>
                <button type="button" onclick={() => annuler()}>Arrêter</button>
              {:else if erreurIa}
                <p class="erreur">{erreurIa}</p>
              {:else if reponseIa}
                <div class="texte">
                  {#each blocs(reponseIa.texte) as b, i (i)}
                    {#if b.liste}
                      <ul>{#each b.lignes as l, j (j)}<li>{#each l as m, k (k)}{#if m.gras}<strong>{m.texte}</strong>{:else}{m.texte}{/if}{/each}</li>{/each}</ul>
                    {:else}
                      <p>{#each b.lignes[0] as m, k (k)}{#if m.gras}<strong>{m.texte}</strong>{:else}{m.texte}{/if}{/each}</p>
                    {/if}
                  {/each}
                </div>
                {#if reponseIa.fin === 'coupee'}<p class="note">Réponse coupée : elle atteignait la longueur maximale.</p>
                {:else if reponseIa.fin === 'plafond'}<p class="note">Réponse arrêtée : la question atteignait le plafond de dépense par question.</p>
                {:else if reponseIa.fin === 'refus'}<p class="note">Claude n'a pas répondu à cette question.</p>{/if}
                {#if reponseIa.sources.length}
                  <p class="sources"><span class="c-mot">Sources web</span>
                    {#each reponseIa.sources as s (s.url)}<button type="button" class="lien" onclick={() => openUrl(s.url)} title={s.url}>{s.titre || new URL(s.url).hostname}</button>{/each}
                  </p>
                {/if}
                <footer>
                  <span>{MODELES[reponseIa.modele].nom}</span>
                  {#if deMemoire}
                    <span>gardée du {dateCourte(reponseIa.le)}, gratuite</span>
                    <button type="button" class="lien" onclick={() => poser(true)}>Redemander (environ {coutLisible(coutEstime(reglages!.modele, reglages!.web))}, au plus {coutMaximal(ia.vue!.resteUsd)})</button>
                  {:else}
                    <span>a coûté {coutLisible(reponseIa.coutUsd)}</span>
                    {#if ia.vue}<span>{coutLisible(ia.vue.depenseUsd)} ce mois-ci sur {coutLisible(ia.vue.reglages.plafondUsd)}</span>{/if}
                  {/if}
                  <button type="button" class="lien" onclick={nouvelleQuestion}>Nouvelle question</button>
                </footer>
                <p class="doux petit">Une IA peut se tromper : les chiffres marqués « données du jeu » viennent du Copilote, le reste est à vérifier en jeu.</p>
              {/if}
            </section>
          {/if}

          {#if reponse}
            <section class="reponse">
              <header>
                <h2>{reponse.titre}</h2>
                {#if reponse.cible && disponible(reponse.cible.module)}<button type="button" class="lien" onclick={() => aller(reponse.cible!)}>Ouvrir dans {NOMS_MODULES[reponse.cible.module]}</button>{/if}
              </header>
              {#if reponse.sous_titre}<p class="doux">{reponse.sous_titre}</p>{/if}
              <ul class="lignes">
                {#each reponse.lignes as l, i (i)}
                  <li>
                    {#if l.cible}
                      <button type="button" class="ligne" onclick={() => aller(l.cible!)}>
                        <span><b>{l.texte}</b>{#if l.detail}<small>{l.detail}</small>{/if}</span>{#if l.valeur}<span class="valeur">{l.valeur}</span>{/if}
                      </button>
                    {:else}
                      <div class="ligne">
                        <span><b>{l.texte}</b>{#if l.detail}<small>{l.detail}</small>{/if}</span>{#if l.valeur}<span class="valeur">{l.valeur}</span>{/if}
                      </div>
                    {/if}
                  </li>
                {/each}
              </ul>
              {#if reponse.note}<p class="note">{reponse.note}</p>{/if}
              <p class="doux petit">Calculé sur ton PC · {reponse.origine} · gratuit</p>
            </section>
          {/if}

          {#if fiches.length}
            <div class="deux">
              <ul class="fiches" role="listbox" aria-label="Fiches trouvées">
                {#each fiches as t, i (t.fiche.id)}
                  <li role="option" aria-selected={i === choisi}>
                    <button type="button" class={{ choisi: i === choisi }} onmouseenter={() => (choisi = i)} onfocus={() => (choisi = i)} onclick={() => { choisi = i; ouvrirFiche(t.fiche); }}>
                      <span class="genre">{NOMS_GENRES[t.fiche.genre]}</span>
                      <span class="nom"><b>{t.fiche.nom_fr ?? t.fiche.nom}</b><small>{[t.fiche.nom_fr && !memeNom(t.fiche.nom_fr, t.fiche.nom) ? t.fiche.nom : '', t.fiche.sous_titre].filter(Boolean).join(' · ')}</small></span>
                    </button>
                  </li>
                {/each}
              </ul>
              {#if fiche && detail}
                <article class="detail">
                  <p class="c-mot">{NOMS_GENRES[fiche.genre]}</p>
                  <h3>{fiche.nom_fr ?? fiche.nom}</h3>
                  <dl>
                    {#each champs as [cle, v] (cle)}
                      <dt>{libelle(cle)}</dt>
                      <dd>
                        {#if estListe(v)}
                          <ul>{#each v.slice(0, 6) as x, i (i)}<li>{enTexte(x)}</li>{/each}</ul>
                          {#if v.length > 6}<small>et {v.length - 6} de plus</small>{/if}
                        {:else}{valeurDe(cle, v)}{/if}
                      </dd>
                    {/each}
                  </dl>
                  {#if typeof detail.remarque === 'string'}<p class="note">{detail.remarque}</p>{/if}
                  {#if moduleDe(fiche.genre)}
                    <button type="button" onclick={() => ouvrirFiche(fiche)}>Ouvrir dans {NOMS_MODULES[moduleDe(fiche.genre)!]} <kbd>Entrée</kbd></button>
                  {/if}
                </article>
              {/if}
            </div>
          {:else if cherchee === question && !reponse && !reponseIa && !ia.enCours && !erreurIa}
            <p class="vide">Rien dans les données du Copilote pour « {question} ».{#if question.length < 3} Continue à écrire.{/if}</p>
          {/if}
        {/if}
      </div>

      {#if pret && question && ia.vue}
        <div class="pied">
          {#if !ia.vue.cle}
            <span class="doux">Pour une question plus libre, l'IA répond avec ta clé API Claude.</span>
            <button type="button" onclick={() => aller({ module: 'parametres' })}>Ajouter ma clé</button>
          {:else if plafondAtteint}
            <span class="doux">Plafond du mois atteint ({coutLisible(ia.vue.reglages.plafondUsd)}). Il se règle dans <button type="button" class="lien" onclick={() => aller({ module: 'parametres' })}>Paramètres</button>.</span>
          {:else}
            <span class="doux">
              {MODELES[ia.vue.reglages.modele].nom}{ia.vue.reglages.web ? ', avec recherche web sur les sites vérifiés' : ', sans recherche web'} ·
              environ {coutLisible(coutEstime(ia.vue.reglages.modele, ia.vue.reglages.web))}, au plus {coutMaximal(ia.vue.resteUsd)} · {coutLisible(ia.vue.depenseUsd)} dépensés ce mois-ci
            </span>
            <button type="button" class="principal" disabled={!pourIa || ia.enCours} onclick={() => poser()}
              title={pourIa ? ceQuiPart : 'Écris une question complète'}>
              {reponseIa && !deMemoire && questionIa !== question ? 'Poser la suite à l\'IA' : 'Demander à l\'IA'} <kbd>Ctrl ↵</kbd>
            </button>
          {/if}
        </div>
      {/if}
    </div>
  </div>
{/if}

<style>
  svg { width: 18px; height: 18px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; flex: none; }
  kbd { font: inherit; font-size: var(--t-mini); padding: 1px 6px; border-radius: var(--r-petit); background: var(--c-voile-fort); color: var(--c-texte-doux); white-space: nowrap; }
  .doux { color: var(--c-texte-doux); }
  .petit { font-size: var(--t-legende); margin: var(--e-2) 0 0; }
  .lien { background: none; border: 0; padding: 0; min-height: 0; color: var(--c-accent-texte); text-decoration: underline; text-underline-offset: 3px; cursor: pointer; box-shadow: none; font: inherit; }

  .voile { position: fixed; inset: 0; z-index: 60; background: rgba(2, 5, 12, 0.62); display: flex; justify-content: center; align-items: flex-start; padding-top: calc(9 * var(--vh, 1vh)); }
  .palette {
    width: min(920px, calc(100vw - 48px)); max-height: calc(80 * var(--vh, 1vh)); display: flex; flex-direction: column;
    background: var(--c-opaque); border-radius: var(--r-grand); box-shadow: inset 0 0 0 1px var(--c-trait-fort), 0 24px 80px rgb(0 0 0 / 60%);
  }

  .saisie { display: flex; align-items: center; gap: var(--e-3); padding: var(--e-3) var(--e-4); border-bottom: 1px solid var(--c-trait); color: var(--c-texte-doux); }
  .saisie input { flex: 1; min-width: 0; background: none; border: 0; box-shadow: none; outline: none; font-size: var(--t-titre); color: var(--c-texte-fort); padding: var(--e-1) 0; }
  .fermer { background: none; border: 0; box-shadow: none; padding: 0; min-height: 0; cursor: pointer; }

  .corps { overflow: auto; padding: var(--e-4); display: grid; gap: var(--e-4); min-height: 120px; }
  .vide { color: var(--c-texte-doux); margin: var(--e-4) 0; text-align: center; }
  .accueil p { margin: 0 0 var(--e-3); }
  .exemples { display: flex; flex-wrap: wrap; gap: var(--e-2); margin-bottom: var(--e-4); }
  .touches { display: grid; grid-template-columns: 1fr 1fr; gap: 6px var(--e-5); margin: 0 0 var(--e-4); font-size: var(--t-petit); color: var(--c-texte-doux); }
  .touches div { display: flex; align-items: center; gap: var(--e-3); }
  .touches dt { flex: none; display: flex; gap: 4px; min-width: 76px; }
  .touches dd { margin: 0; }
  kbd { display: inline-grid; place-items: center; min-width: 24px; height: 24px; padding: 0 6px; border-radius: var(--r-petit); background: var(--c-creux); box-shadow: inset 0 0 0 1px var(--c-trait-fort), inset 0 -2px 0 rgba(140, 185, 255, 0.14); font: inherit; font-size: var(--t-mini); font-weight: 600; color: var(--c-texte-fort); }

  section { border-radius: var(--r-grand); padding: var(--e-4); background: var(--plaque); box-shadow: var(--ombre-plaque); }
  section header { display: flex; align-items: baseline; gap: var(--e-3); justify-content: space-between; }
  h2 { font-size: var(--t-titre); margin: 0; color: var(--c-texte-fort); }
  section > p { margin: var(--e-1) 0 0; }
  .note { color: var(--c-attention-texte); font-size: var(--t-legende); margin-top: var(--e-3); }

  .lignes { list-style: none; margin: var(--e-3) 0 0; padding: 0; display: grid; gap: 2px; }
  .ligne { display: flex; justify-content: space-between; align-items: center; gap: var(--e-4); width: 100%; text-align: left; padding: 6px var(--e-3); min-height: 0; border: 0; border-radius: var(--r-moyen); background: var(--c-voile); color: var(--c-texte); box-shadow: none; font: inherit; }
  button.ligne { cursor: pointer; }
  button.ligne:hover { background: var(--c-voile-fort); }
  .ligne b, .nom b { display: block; font-weight: 600; color: var(--c-texte-fort); }
  small { display: block; color: var(--c-texte-doux); font-size: var(--t-legende); }
  .valeur { font-variant-numeric: tabular-nums; font-weight: 600; color: var(--c-accent-texte); white-space: nowrap; }

  .ia { box-shadow: inset 0 0 0 1px rgba(var(--rvb-accent), 0.4); }
  .ia header { justify-content: flex-start; }
  .texte { margin-top: var(--e-2); max-width: 72ch; }
  .texte p { margin: 0 0 var(--e-2); }
  .texte ul { margin: 0 0 var(--e-2); padding-left: 1.2em; }
  .texte strong { color: var(--c-texte-fort); }
  .erreur { color: var(--c-danger-texte); }
  .etapes { margin: var(--e-2) 0 var(--e-3); padding-left: 1.4em; color: var(--c-texte); }
  .etapes li.fait { color: var(--c-texte-doux); }
  .etapes li:last-child { color: var(--c-info-texte); }
  .sources { display: flex; flex-wrap: wrap; gap: var(--e-3); align-items: baseline; }
  .ia footer { display: flex; flex-wrap: wrap; gap: var(--e-2) var(--e-4); margin-top: var(--e-3); color: var(--c-texte-doux); font-size: var(--t-legende); }

  .deux { display: grid; grid-template-columns: minmax(0, 5fr) minmax(0, 6fr); gap: var(--e-4); align-items: start; }
  .fiches { list-style: none; margin: 0; padding: 0; display: grid; gap: 2px; }
  .fiches button { display: grid; grid-template-columns: 84px 1fr; gap: var(--e-3); align-items: baseline; width: 100%; text-align: left; padding: 7px var(--e-3); min-height: 0; border: 0; border-radius: var(--r-moyen); background: none; box-shadow: none; color: var(--c-texte); cursor: pointer; font: inherit; }
  .fiches button.choisi { background: var(--c-accent-fond); box-shadow: inset 2px 0 0 var(--c-accent); }
  .genre { font-size: var(--t-mini); letter-spacing: 0.07em; text-transform: uppercase; color: var(--c-texte-discret); }
  .nom small { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .nom { min-width: 0; }

  .detail { border-radius: var(--r-grand); padding: var(--e-4); background: var(--plaque); box-shadow: var(--ombre-plaque); position: sticky; top: 0; }
  .detail p { margin: 0; }
  h3 { margin: 2px 0 var(--e-3); font-size: var(--t-titre); color: var(--c-texte-fort); }
  dl { margin: 0 0 var(--e-3); display: grid; grid-template-columns: max-content 1fr; gap: 6px var(--e-4); font-size: var(--t-petit); }
  dt { color: var(--c-texte-doux); }
  dd { margin: 0; min-width: 0; overflow-wrap: anywhere; }
  dd ul { margin: 0; padding-left: 1.1em; }

  .pied { display: flex; align-items: center; justify-content: space-between; gap: var(--e-4); padding: var(--e-3) var(--e-4); border-top: 1px solid var(--c-trait); font-size: var(--t-legende); }
  .pied button { flex: none; }
  .pied kbd { background: rgb(0 0 0 / 18%); color: inherit; }
</style>
