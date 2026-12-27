<script lang="ts">
  // « Entraide » : revenir à un endroit précis, retrouver où l'on est mort, appeler à l'aide et signaler
  // un danger par un code à coller sur Discord. Tout part de /showlocation, que le joueur tape dans le
  // jeu (ADR 0034) : aucun serveur, et rien de la télémétrie dans un code.
  import { onMount } from 'svelte';
  import { Icone, Onglets, fleches, formatDuree, type NomIcone } from '@copilote/ui';
  import {
    approche, BESOINS, DANGERS, ephemere, MAX, TYPES, titreRepere, vent,
    type BesoinAide, type GenreDanger, type Repere, type Systeme, type TypeRepere,
  } from '@copilote/entraide';
  import { horloge } from '../lib/etat.svelte';
  import { demanderFiche } from '../lib/demande.svelte';
  import {
    actifs, ajouter, chargerMonde, collerPosition, direEndroit, enregistrerEntraide, entraide, guider, messageDe, mondePret, recevoirCode, retirer, retourVers,
    situation, suivrePositions, SYSTEMES,
  } from '../lib/entraide.svelte';
  import { astreEntier } from '../lib/monde';
  import { distanceRepere } from '../lib/reperes';
  import { aller } from '../lib/navigation.svelte';
  import { ouvrirPerte, perteVers, relirePertes } from '../lib/pertes.svelte';

  type Mode = 'endroit' | 'secours' | 'danger' | 'code';
  const MODES: { id: Mode; nom: string }[] = [
    { id: 'endroit', nom: 'Garder l\'endroit' }, { id: 'secours', nom: 'Demander de l\'aide' }, { id: 'danger', nom: 'Signaler un danger' }, { id: 'code', nom: 'J\'ai reçu un code' },
  ];
  const SORTES = (['endroit', 'vaisseau', 'cargaison', 'minerai'] as TypeRepere[]).map((id) => ({ id, nom: TYPES[id] }));
  const PICTOS: Record<TypeRepere, NomIcone> = { endroit: 'lieu', vaisseau: 'vaisseau', cargaison: 'charge', minerai: 'minage', danger: 'alerte', secours: 'coeur', mort: 'lieu' };

  let message = $state('');
  let erreur = $state(false);
  let choisi = $state<string | null>(entraide.guide);
  /** Le formulaire ouvert à la place de la fiche. */
  let mode = $state<Mode | null>(null);
  let sorte = $state<TypeRepere>('endroit');
  let besoin = $state<BesoinAide>('soins');
  let danger = $state<GenreDanger>('interdiction');
  let nom = $state(''), note = $state(''), code = $state('');

  onMount(() => { relirePertes().catch(() => {}); chargerMonde().catch((e) => dire(`Carte illisible : ${e}`, true)); });
  function dire(texte: string, rate = false) { message = texte; erreur = rate; }

  const pret = $derived(mondePret() !== null);
  const ici = $derived(pret ? situation() : null);
  const liste = $derived(actifs());
  const repere = $derived(mode ? null : (liste.find((r) => r.id === choisi) ?? liste[0] ?? null));
  const retour = $derived(repere ? retourVers(repere) : null);
  const age = $derived(entraide.dernier ? Math.max(0, (horloge.maintenant - entraide.dernier.le) / 1000) : 0);
  /** Une position plus vieille que cela n'est sans doute plus la bonne pour appeler à l'aide. */
  const vieille = $derived(age > 300);
  const ilYA = (ms: number) => { const s = Math.max(0, (horloge.maintenant - ms) / 1000); return s < 60 ? 'à l\'instant' : `il y a ${formatDuree(s)}`; };

  async function coller() {
    try { dire(await collerPosition()); } catch (e) { dire(`Presse-papiers illisible : ${e}`, true); }
  }
  async function basculer(e: Event) {
    const actif = (e.currentTarget as HTMLInputElement).checked;
    try { await suivrePositions(actif); } catch (x) { dire(`Réglage refusé : ${x}`, true); }
  }
  function ouvrir(m: Mode) {
    mode = m;
    nom = note = code = '';
    dire('');
  }
  function choisirSysteme(s: string) { entraide.systeme = s as Systeme; enregistrerEntraide(); }

  function creer(e: SubmitEvent) {
    e.preventDefault();
    if (mode === 'code') return recevoir();
    if (!ici?.sur) return;
    const type: TypeRepere = mode === 'secours' ? 'secours' : mode === 'danger' ? 'danger' : sorte;
    const r = ajouter({ type, detail: type === 'secours' ? besoin : type === 'danger' ? danger : null, nom: nom.trim(), note: note.trim(), de: type === 'secours' || type === 'danger' ? entraide.pseudo.trim() : '', ancre: $state.snapshot(ici.ancre) });
    choisi = r.id;
    mode = null;
    if (ephemere(type)) void copier(r);
    else dire('Endroit gardé.');
  }
  function recevoir() {
    const lu = recevoirCode(code);
    if (!lu.ok) return dire({ absent: 'Aucun code dans ce texte. Un code commence par COPSC1.', abime: 'Ce code est incomplet : recopie tout le message.', perime: 'Cet appel ou ce danger date de plus d\'une heure : il n\'est plus valable.' }[lu.raison], true);
    choisi = lu.repere.id;
    mode = null;
    dire('Repère reçu.');
  }
  async function copier(r: Repere) {
    try {
      await navigator.clipboard.writeText(messageDe(r));
      dire('Message copié : colle-le sur Discord.');
    } catch (e) { dire(`Copie refusée : ${e}`, true); }
  }
  function voirSurCarte(r: Repere) {
    demanderFiche('carte', `lieu:${r.ancre.corps ?? `${r.ancre.systeme}`}`);
    aller('carte');
  }

  const reperesProches = $derived.by(() => {
    const m = mondePret(), c = repere?.ancre.corps;
    if (!m || !c || !repere || astreEntier(repere.ancre)) return null;
    return { marqueur: approche(repere.ancre, m.marqueurs.get(c) ?? [], m.corps), lieu: approche(repere.ancre, m.lieux.get(c) ?? [], m.corps) };
  });
  /** Dans la liste : sa distance quand on la connaît, et son astre. L'endroit complet est dans la fiche. */
  function enBref(r: Repere) {
    const t = retourVers(r), ou = mondePret()?.corps.find((c) => c.id === r.ancre.corps)?.nom ?? `Espace de ${r.ancre.systeme[0].toUpperCase()}${r.ancre.systeme.slice(1)}`;
    return t ? `${ou}, à ${distanceRepere(t.sol?.distance ?? t.distance)}` : ou;
  }
  /** Le film de cette mort, s'il a été gardé. */
  const film = $derived(repere?.type === 'mort' && !repere.recu ? perteVers(repere.creeLe) : null);
  const virage = $derived(retour?.marche?.virage ?? null);
  const suivi = $derived(!!repere && entraide.guide === repere.id);
  const denivele = (m: number) => (Math.abs(m) < 100 ? 'même altitude' : `${distanceRepere(m)} plus ${m > 0 ? 'haut' : 'bas'}`);
</script>

<div class="page">
  <section class="c-plaque position" aria-label="Ma position exacte">
    <div class="ou">
      <span class="c-mot">Ma position exacte</span>
      {#if entraide.dernier}
        <strong>{ici ? direEndroit(ici.ancre) : pret ? 'En plein espace' : 'Lecture de la carte…'}</strong>
        <span class={['c-legende', { vieille }]}>Copiée {ilYA(entraide.dernier.le)}{vieille ? ', refais-la si tu as bougé' : ''}</span>
      {:else}
        <strong>Pas encore donnée</strong>
        <span class="c-legende">Dans le chat du jeu, tape <kbd>/showlocation</kbd> puis Entrée : le jeu copie ta position.</span>
      {/if}
    </div>
    {#if entraide.dernier && pret && !ici?.sur}
      <div class="systeme">
        <span class="c-legende">Le jeu ne dit pas dans quel système. Tu es dans :</span>
        <Onglets nom="Système" choix={SYSTEMES.map((s) => ({ id: s, nom: s[0].toUpperCase() + s.slice(1) }))} actif={entraide.systeme ?? ''} onchoisir={choisirSysteme} />
      </div>
    {/if}
    <label class="auto" title="Le Copilote ne regarde que ce que /showlocation copie. Tout autre texte copié est ignoré, jamais gardé.">
      <input type="checkbox" checked={entraide.suivre} onchange={basculer} />
      <span>La lire toute seule<small>dès que tu tapes /showlocation</small></span>
    </label>
    <button type="button" class="second" onclick={coller}>Coller ma position</button>
  </section>

  <div class="deux">
    <section class="c-plaque gauche" aria-label="Repères">
      <div class="actions" role="group" aria-label="Ajouter">
        {#each MODES as m (m.id)}<button type="button" aria-pressed={mode === m.id} class={{ on: mode === m.id }} onclick={() => ouvrir(m.id)}>{m.nom}</button>{/each}
      </div>
      <h2>Mes repères</h2>
      <ul class="liste c-defile" {@attach fleches}>
        {#each liste as r (r.id)}
          {const actif = $derived(r === repere)}
          <li><button type="button" class={['ligne', r.type, { choisie: actif }]} aria-current={actif} onclick={() => { choisi = r.id; mode = null; }}>
            <Icone nom={PICTOS[r.type]} />
            <span class="noms"><b>{titreRepere(r)}</b><small>{pret ? enBref(r) : ''}</small></span>
            {#if entraide.guide === r.id}<span class="c-etiq actif">Suivi</span>{/if}
          </button></li>
        {:else}<li class="c-vide rien">Rien pour l'instant. Garde l'endroit où tu laisses un vaisseau, une cargaison ou une grotte pleine de gemmes : tu y seras guidé au retour.</li>{/each}
      </ul>
    </section>

    <section class="c-plaque fiche c-defile" aria-label={mode ? MODES.find((m) => m.id === mode)?.nom : 'Repère choisi'}>
      <p class={['c-legende', 'dit', { erreur }]} role="status">{message}</p>
      {#if mode}
        <form onsubmit={creer}>
          <h2 class="titre">{MODES.find((m) => m.id === mode)?.nom}</h2>
          {#if mode === 'code'}
            <label><span>Le message reçu, en entier ou seulement son code</span><textarea rows="5" bind:value={code} placeholder="COPSC1.…"></textarea></label>
          {:else}
            {#if mode === 'endroit'}
              <Onglets nom="Sorte" choix={SORTES} actif={sorte} onchoisir={(id: string) => (sorte = id as TypeRepere)} />
              <label><span>Nom</span><input type="text" bind:value={nom} maxlength={MAX.nom} placeholder={TYPES[sorte]} /></label>
            {:else if mode === 'secours'}
              <div class="puces" role="group" aria-label="Ce qu'il te faut">{#each Object.entries(BESOINS) as [id, n] (id)}<button type="button" aria-pressed={besoin === id} class={{ on: besoin === id }} onclick={() => (besoin = id as BesoinAide)}>{n}</button>{/each}</div>
            {:else}
              <div class="puces" role="group" aria-label="Quel danger">{#each Object.entries(DANGERS) as [id, n] (id)}<button type="button" aria-pressed={danger === id} class={{ on: danger === id }} onclick={() => (danger = id as GenreDanger)}>{n}</button>{/each}</div>
            {/if}
            <label><span>Précision</span><input type="text" bind:value={note} maxlength={MAX.note} placeholder={mode === 'secours' ? 'Ex. : jambe cassée, pirates partis' : mode === 'danger' ? 'Ex. : deux Mantis, un Cutlass' : 'Ex. : entrée de la grotte, côté nord'} /></label>
            {#if mode !== 'endroit'}<label><span>Ton nom dans le message</span><input type="text" bind:value={entraide.pseudo} onchange={enregistrerEntraide} maxlength={MAX.de} placeholder="Facultatif" /></label>{/if}
            <p class={['c-legende', { vieille: !ici?.sur || vieille }]}>
              {#if !entraide.dernier}Il manque ta position : tape /showlocation dans le jeu{entraide.suivre ? '.' : ', puis « Coller ma position ».'}
              {:else if !ici?.sur}Choisis d'abord ton système, en haut.
              {:else}{direEndroit(ici.ancre)}, position copiée {ilYA(entraide.dernier.le)}.{/if}
            </p>
          {/if}
          <div class="pied">
            <button type="button" onclick={() => { mode = null; dire(''); }}>Annuler</button>
            <button type="submit" class="principal" disabled={mode === 'code' ? !code.trim() || !pret : !ici?.sur}>{mode === 'code' ? 'Ajouter' : mode === 'endroit' ? 'Garder' : 'Copier le message'}</button>
          </div>
          {#if mode === 'secours' || mode === 'danger'}<p class="c-legende">Le message se colle sur Discord. Il se lit sans le Copilote ; ceux qui l'ont y collent le code pour être guidés, et prévenus si le danger est sur leur route. Il s'éteint après une heure.</p>{/if}
        </form>
      {:else if repere}
        <div class="tete">
          <h2 class="titre">{titreRepere(repere)}</h2>
          <span class="c-legende">{TYPES[repere.type]}, {ilYA(repere.creeLe)}{repere.recu ? `, reçu${repere.de ? ` de ${repere.de}` : ''}` : ''}{repere.finLe ? `, encore ${formatDuree((repere.finLe - horloge.maintenant) / 1000)}` : ''}</span>
          <p>{pret ? direEndroit(repere.ancre) : ''}</p>
          {#if repere.note}<p class="note">{repere.note}</p>{/if}
        </div>

        {#if retour}
          <div class="mesures">
            <div><span class="c-mot">Distance</span><b class="c-n2">{retour.arrive ? 'Tu y es' : distanceRepere(retour.sol?.distance ?? retour.distance)}</b>{#if retour.sol && !retour.arrive}<small>{denivele(retour.sol.denivele)}</small>{/if}</div>
            {#if retour.sol && !retour.arrive}
              <div><span class="c-mot">Cap</span><b class="c-n2">{Math.round(retour.sol.cap) % 360}°</b><small>{vent(retour.sol.cap)}</small></div>
              <div class="virage"><span class="c-mot">À tourner</span>
                {#if virage !== null}
                  <span class="fleche"><svg viewBox="0 0 24 24" aria-hidden="true" style:transform="rotate({virage}deg)"><path d="M12 3l6 16-6-4-6 4z" /></svg><b class="c-n2">{Math.abs(virage) < 5 ? 'Tout droit' : `${Math.round(Math.abs(virage))}°`}</b></span>
                  <small>{Math.abs(virage) < 5 ? '' : virage > 0 ? 'à droite' : 'à gauche'}</small>
                {:else}<b class="c-n2 c-absent">–</b><small>avance, puis retape /showlocation</small>{/if}
              </div>
            {/if}
            {#if retour.marche?.arriveeS && !retour.arrive}<div><span class="c-mot">À cette allure</span><b class="c-n2">{formatDuree(retour.marche.arriveeS)}</b></div>{/if}
          </div>
        {:else if astreEntier(repere.ancre)}<p class="c-legende">Le jeu n'a donné que l'astre : pas d'endroit précis où te guider.</p>
        {:else}<p class="c-legende">{entraide.dernier && ici ? 'Ce repère est dans un autre système que toi.' : 'Donne ta position avec /showlocation pour avoir la distance et le cap.'}</p>{/if}

        {#if repere.approximatif}<p class="c-legende vieille">Endroit approximatif, tiré du dernier lieu connu. Il ne se partage pas.</p>{/if}
        {#if reperesProches?.lieu || reperesProches?.marqueur}
          <dl>
            {#if reperesProches.lieu}<div><dt>Lieu connu le plus proche</dt><dd>{reperesProches.lieu.nom}<small>le repère est à {distanceRepere(reperesProches.lieu.distance)}, cap {Math.round(reperesProches.lieu.cap)}°</small></dd></div>{/if}
            {#if reperesProches.marqueur}<div><dt>Depuis l'orbite</dt><dd>{reperesProches.marqueur.nom}<small>marqueur le plus proche du repère</small></dd></div>{/if}
          </dl>
        {/if}

        <div class="pied">
          <button type="button" class={suivi ? 'second' : 'principal'} onclick={() => guider(suivi ? null : repere.id)} disabled={astreEntier(repere.ancre)}>{suivi ? 'Arrêter le suivi' : 'M\'y guider'}</button>
          {#if !repere.approximatif}<button type="button" onclick={() => copier(repere)}>Copier pour Discord</button>{/if}
          {#if film}<button type="button" onclick={() => ouvrirPerte(film.tsMs)}>Revoir la dernière minute</button>{/if}
          {#if repere.ancre.corps}<button type="button" onclick={() => voirSurCarte(repere)}>Voir sur la carte</button>{/if}
          <button type="button" class="effacer" onclick={() => { retirer(repere.id); dire('Repère effacé.'); }}>Effacer</button>
        </div>
        {#if suivi}<p class="c-legende">Retape /showlocation en route : la distance et le virage se mettent à jour ici, sur le HUD et à la voix si elle est active.{entraide.suivre ? '' : ' Coche « La lire toute seule » pour ne pas revenir dans l\'app.'}</p>{/if}
      {:else}
        <div class="accueil c-vide">
          <p>Tape /showlocation dans le chat du jeu, là où tu veux revenir, puis « Garder l'endroit ».</p>
          <p>Le Copilote suit la rotation des planètes : le repère reste au bon endroit, même des heures après.</p>
        </div>
      {/if}
    </section>
  </div>
  <p class="c-legende bas">Tes repères restent sur ce PC. Un code ne contient que l'endroit, l'heure et ce que tu as écrit, et ne part que si tu le colles toi-même. Rotation des astres : relevés de la communauté, pas encore vérifiés en jeu avec le Copilote.</p>
</div>

<style>
  .page { height: 100%; display: flex; flex-direction: column; gap: var(--e-3); }
  p, h2 { margin: 0; }
  .position { flex: none; display: flex; align-items: center; gap: var(--e-3) var(--e-5); flex-wrap: wrap; padding: 14px 18px; }
  .ou { flex: 1 1 340px; min-width: 0; display: flex; flex-direction: column; gap: 3px; }
  .ou strong { color: var(--c-texte-fort); font-size: var(--t-titre); font-weight: 600; }
  .systeme { display: flex; flex-direction: column; gap: 5px; }
  .auto { display: flex; align-items: center; gap: var(--e-2); cursor: pointer; }
  .auto span { display: flex; flex-direction: column; line-height: 1.25; }
  .auto small, .mesures small, dd small { font-size: var(--t-mini); color: var(--c-texte-doux); }
  .vieille { color: var(--c-attention); }
  kbd { padding: 1px 6px; border-radius: var(--r-petit); background: var(--c-creux); box-shadow: inset 0 0 0 1px var(--c-trait); font: inherit; color: var(--c-texte-fort); }
  .deux { flex: 1; min-height: 0; display: grid; grid-template-columns: minmax(300px, 400px) minmax(0, 1fr); gap: var(--e-3); }
  .gauche { display: flex; flex-direction: column; gap: var(--e-2); min-height: 0; padding: 14px; }
  .gauche h2 { margin-top: var(--e-2); font-size: var(--t-mini); font-weight: 600; letter-spacing: var(--capitales); text-transform: uppercase; color: var(--c-texte); }
  .actions { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
  .actions button { padding-inline: 8px; }
  .on { background: var(--c-accent-fond); box-shadow: inset 0 0 0 1px var(--c-accent); color: var(--c-accent-texte); }
  .liste { flex: 1; min-height: 0; overflow: auto; list-style: none; margin: 0 -6px; padding: 0; }
  .ligne { display: flex; align-items: center; gap: var(--e-3); width: 100%; min-height: 54px; padding: 6px 10px; background: none; box-shadow: none; text-align: left; font-weight: 400; }
  .ligne:hover { background: var(--c-voile); box-shadow: none; }
  .ligne.choisie { background: var(--c-accent-fond); box-shadow: inset 2px 0 0 var(--c-accent); }
  .ligne > :global(svg) { flex: none; color: var(--c-accent); }
  .ligne.danger > :global(svg), .ligne.mort > :global(svg) { color: var(--c-danger); }
  .ligne.secours > :global(svg) { color: var(--c-attention); }
  .noms { flex: 1; min-width: 0; display: flex; flex-direction: column; }
  .noms b, .noms small { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .noms b { font-weight: 550; font-size: var(--t-petit); }
  .noms small { font-size: var(--t-mini); color: var(--c-texte-doux); }
  .rien { padding: var(--e-3) 6px; }
  .fiche { min-height: 0; overflow: auto; display: flex; flex-direction: column; gap: var(--e-4); padding: 18px 22px; }
  .dit:empty { display: none; }
  .dit { color: var(--c-ok); }
  .dit.erreur { color: var(--c-attention); }
  .titre { font-size: 1.5rem; font-stretch: 86%; font-weight: 600; color: var(--c-texte-fort); }
  .tete { display: flex; flex-direction: column; gap: 4px; }
  .tete p { color: var(--c-texte); }
  .tete .note { color: var(--c-texte-fort); }
  .mesures { display: flex; flex-wrap: wrap; gap: var(--e-4) var(--e-6, 40px); padding: var(--e-3) 0; border-block: 1px solid var(--c-trait); }
  .mesures > div { display: flex; flex-direction: column; gap: 6px; min-width: 110px; }
  .fleche { display: flex; align-items: center; gap: 10px; }
  .fleche svg { width: 28px; height: 28px; fill: var(--c-accent); }
  dl { margin: 0; display: grid; grid-template-columns: repeat(auto-fit, minmax(230px, 1fr)); gap: var(--e-3); }
  dt { font-size: var(--t-mini); color: var(--c-texte-doux); }
  dd { margin: 2px 0 0; color: var(--c-texte-fort); display: flex; flex-direction: column; }
  form { display: flex; flex-direction: column; gap: var(--e-3); max-width: 640px; }
  form label { display: flex; flex-direction: column; gap: 5px; }
  form label > span { font-size: var(--t-mini); color: var(--c-texte-doux); }
  textarea { width: 100%; resize: vertical; font: inherit; padding: 10px 13px; border: 0; border-radius: var(--r-moyen); background: var(--c-creux); box-shadow: inset 0 0 0 1px var(--c-trait); color: var(--c-texte-fort); }
  textarea:focus-visible { outline: none; box-shadow: inset 0 0 0 1.5px var(--c-accent); }
  .puces, .pied { display: flex; flex-wrap: wrap; gap: var(--e-2); }
  .effacer { margin-left: auto; }
  .accueil { flex: 1; display: flex; flex-direction: column; justify-content: center; align-items: center; gap: var(--e-2); text-align: center; }
  .bas { flex: none; }
  @container (max-width: 820px) { .page { height: auto; } .deux { grid-template-columns: 1fr; } }
</style>
