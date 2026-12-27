<script lang="ts">
  // Avant de partir. À gauche, ce que le jeu confirme : ça se coche seul, et chaque oubli montre la touche
  // qui le règle (l'app n'actionne rien). À droite, la liste que le joueur écrit et coche lui-même.
  import { direSouci, noterPose, NOTES_POSE, POINTS_DEPART, type PointDepart } from '@copilote/domaine';
  import type { Ev } from '@copilote/session';
  import { Icone, Tuile } from '@copilote/ui';
  import { depart, pointsDepart, sansTouche, toucheDepart } from '../lib/depart.svelte';
  import { etat } from '../lib/etat.svelte';
  import { lisible } from '../lib/journal';
  import { enregistrer, reglages } from '../lib/reglages.svelte';
  import { carnet, enregistrerCarnet, nouvelId } from '../lib/session.svelte';
  import { commandesActives } from '../lib/voix-reglages.svelte';
  import { suivreTouches } from '../lib/touchesJeu.svelte';

  let { evenements }: { evenements: Ev[] } = $props();
  $effect(suivreTouches);

  const auxCommandes = $derived(etat.contexte === 'pilote' && !!etat.vol);
  const points = $derived(auxCommandes ? pointsDepart() : []);
  const bons = $derived(points.filter((p) => p.bon).length);
  const soucis = $derived(points.filter((p) => p.bon === false).length);
  const note = $derived(!auxCommandes ? null : !etat.vol!.atterri ? 'en vol' : soucis ? `${soucis} à voir` : depart.prepare ? 'prêt à partir' : `${bons} sur ${points.length}`);
  const pc = (x: number) => `${Math.round(x * 100)}\u00a0%`;
  const majuscule = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
  const titre = (p: PointDepart) => majuscule(p.bon === false || p.part !== undefined ? direSouci(p) : p.nom);

  function basculerPoint(id: string) {
    const c = reglages.depart.coupes;
    reglages.depart.coupes = c.includes(id) ? c.filter((x) => x !== id) : [...c, id];
    enregistrer();
  }

  const poses = $derived(evenements.filter((e) => e.genre === 'pose' && typeof e.donnees.descente_ms === 'number').sort((a, b) => b.ts_ms - a.ts_ms).slice(0, 6).map((e) => {
    const d = e.donnees as Record<string, number | string | null>, n = (x: unknown) => (typeof x === 'number' ? x : 0);
    const mesure = { descenteMs: n(d.descente_ms), deriveMs: n(d.derive_ms), rebonds: n(d.rebonds), coquePerdue: n(d.coque_perdue) };
    return { id: e.id, le: e.ts_ms, vaisseau: String(d.vaisseau ?? ''), lieu: d.lieu ? lisible(d.lieu) : null, ...mesure, ...NOTES_POSE[noterPose(mesure)] };
  }));
  const vitesse = (x: number) => x.toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const quand = (t: number) => new Date(t).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

  let nouveau = $state('');
  let modifier = $state(false);
  const faits = $derived(carnet.depart.filter((p) => p.fait).length);
  const pret = $derived(carnet.depart.length > 0 && faits === carnet.depart.length);

  function ajouter(e: SubmitEvent) {
    e.preventDefault();
    const texte = nouveau.trim();
    if (!texte) return;
    carnet.depart.push({ id: nouvelId(), texte, fait: false });
    nouveau = '';
    enregistrerCarnet();
  }
  function retirer(id: string) {
    carnet.depart = carnet.depart.filter((p) => p.id !== id);
    enregistrerCarnet();
  }
  function monter(i: number) {
    if (i <= 0) return;
    [carnet.depart[i - 1], carnet.depart[i]] = [carnet.depart[i], carnet.depart[i - 1]];
    enregistrerCarnet();
  }
  function toutDecocher() {
    for (const p of carnet.depart) p.fait = false;
    enregistrerCarnet();
  }
</script>

<div class="deux">
  <Tuile etiquette="Vu par le jeu" icone="vaisseau" ton={auxCommandes && etat.vol?.atterri && soucis ? 'attention' : 'neutre'} {note}>
    {#if auxCommandes}
      <ul>
        {#each points as p (p.id)}
          {const touche = $derived(p.bon === false ? toucheDepart(p.id) : null)}
          <li class={['vu', p.bon === null ? 'inconnu' : p.bon ? 'bon' : 'souci']}>
            <span class="etat" role="img" aria-label={p.bon === null ? 'Inconnu' : p.bon ? 'Bon' : 'À voir'}>{#if p.bon}<Icone nom="fait" />{:else if p.bon === false}<Icone nom="alerte" />{:else}–{/if}</span>
            <span class="quoi">{titre(p)}{#if p.bon === null}<small>{p.attente ?? 'le jeu ne le dit pas pour ce vaisseau'}</small>{:else if p.bon === false && p.dire && commandesActives()}<small>à la voix : « {p.dire} »</small>{/if}</span>
            {#if touche}<kbd title={touche.long}>{touche.court}</kbd>{:else if p.bon === false && sansTouche(p.id)}<span class="c-legende" title="Tu peux en poser une dans les options du jeu, ou passer par le menu d'interaction">aucune touche posée</span>{/if}
          </li>
        {:else}
          <li class="c-vide">Tu as coupé tous les points. Remets-en dans « Choisir ce qui est vérifié ».</li>
        {/each}
      </ul>
    {:else}
      <p class="c-vide">Installe-toi aux commandes d'un vaisseau : portes, moteurs, boucliers, coque et carburant se cochent seuls dès que le jeu les confirme.</p>
    {/if}
    <details>
      <summary>Choisir ce qui est vérifié</summary>
      <div class="choix">
        {#each POINTS_DEPART as p (p.id)}<label><input type="checkbox" checked={!reglages.depart.coupes.includes(p.id)} onchange={() => basculerPoint(p.id)} />{p.nom}</label>{/each}
      </div>
      <label class="curseur">Prévenir si un réservoir est sous <b>{pc(reglages.depart.carburantMin)}</b>
        <input type="range" min="0.1" max="0.9" step="0.1" bind:value={reglages.depart.carburantMin} style:--p={((reglages.depart.carburantMin - 0.1) / 0.8) * 100} onchange={enregistrer} /></label>
      <p class="c-legende">L'annonce vocale se règle dans Paramètres › Voix, l'affichage sur le jeu dans Paramètres › HUD sur le jeu.</p>
    </details>
  </Tuile>

  <Tuile etiquette="Ta liste" icone="fait" ton={pret ? 'voix' : 'neutre'} note={`${faits} sur ${carnet.depart.length}`}>
    {#snippet outils()}
      <button type="button" class="petit" onclick={toutDecocher} disabled={!faits}>Tout décocher</button>
      <button type="button" class="petit" onclick={() => (modifier = !modifier)}>{modifier ? 'Terminer' : 'Modifier la liste'}</button>
    {/snippet}
    <div class="c-barre ok" style:--p={carnet.depart.length ? (faits / carnet.depart.length) * 100 : 0}><i></i></div>
    <ul>
      {#each carnet.depart as p, i (p.id)}
        <li class={{ fait: p.fait }}>
          {#if modifier}
            <input type="text" bind:value={p.texte} onchange={enregistrerCarnet} aria-label="Texte du point" />
            <button type="button" class="petit" onclick={() => monter(i)} disabled={i === 0}>Monter</button>
            <button type="button" class="petit" onclick={() => retirer(p.id)}>Retirer</button>
          {:else}
            <label><input type="checkbox" bind:checked={p.fait} onchange={enregistrerCarnet} /><span>{p.texte}</span></label>
          {/if}
        </li>
      {:else}
        <li class="c-vide">La liste est vide : ajoute ce que tu veux vérifier avant chaque sortie.</li>
      {/each}
    </ul>
    <form onsubmit={ajouter}>
      <input type="text" bind:value={nouveau} placeholder="Ajouter un point, par exemple : prévenir l'équipage du lieu de rendez-vous" maxlength="120" />
      <button type="submit" disabled={!nouveau.trim()}>Ajouter</button>
    </form>
    <label class="option"><input type="checkbox" bind:checked={reglages.depart.decocher} onchange={enregistrer} />Tout décocher après le décollage, pour la prochaine fois</label>
    {#if pret}<strong class="c-ton-ok">Tout est coché : bon vol.</strong>{/if}
  </Tuile>

  {#if poses.length}
    <div class="large">
      <Tuile etiquette="Tes derniers posés" icone="train">
        <table class="c-tableau">
          <thead><tr><th>Douceur</th><th class="n">Au contact</th><th>Vaisseau</th><th>Lieu</th><th>Quand</th></tr></thead>
          <tbody>
            {#each poses as p (p.id)}
              <tr>
                <td class="c-ton-{p.ton}">{p.nom}{#if p.rebonds}<small>{p.rebonds} rebond{p.rebonds > 1 ? 's' : ''}</small>{/if}{#if p.coquePerdue >= 0.01}<small>coque −{pc(p.coquePerdue)}</small>{/if}</td>
                <td class="n">{vitesse(p.descenteMs)} m/s</td><td>{p.vaisseau}</td>
                <td>{#if p.lieu}{p.lieu}{:else}<span class="c-absent" title="Le jeu n'a pas donné de lieu">—</span>{/if}</td><td>{quand(p.le)}</td>
              </tr>
            {/each}
          </tbody>
        </table>
      </Tuile>
    </div>
  {/if}
</div>

<style>
  .deux { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(420px, 100%), 1fr)); gap: var(--e-3); align-items: start; max-width: 1280px; }
  .large { grid-column: 1 / -1; }
  .vu { gap: var(--e-3); padding: 5px 0; }
  .etat { flex: none; width: 18px; display: grid; place-items: center; color: var(--c-texte-discret); }
  .bon .etat { color: var(--c-ok); }
  .souci .etat, .souci .quoi { color: var(--c-attention-texte); }
  .inconnu .quoi { color: var(--c-texte-doux); }
  .quoi { flex: 1; min-width: 0; }
  small { display: block; color: var(--c-texte-doux); font-size: var(--t-legende); }
  td small { display: inline; margin-left: var(--e-2); }
  .n { text-align: right; font-variant-numeric: tabular-nums; }
  kbd { flex: none; padding: 3px 9px; border: 1px solid var(--c-trait-fort); border-radius: var(--r-petit); background: var(--c-creux); font: inherit; font-size: var(--t-petit); color: var(--c-texte-fort); }
  .choix { display: grid; grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); gap: 0 var(--e-3); }
  .choix label, .option { display: flex; align-items: center; gap: var(--e-2); min-height: 36px; cursor: pointer; }
  .option { color: var(--c-texte-doux); font-size: var(--t-petit); }
  .curseur { display: flex; flex-wrap: wrap; align-items: center; gap: var(--e-2); min-height: 40px; }
  .curseur input { flex: 1; min-width: 140px; }
  ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; }
  li { display: flex; align-items: center; gap: var(--e-2); min-height: 44px; border-bottom: 1px solid rgba(140, 185, 255, 0.1); }
  li label { flex: 1; display: flex; align-items: center; gap: var(--e-3); min-height: 44px; cursor: pointer; }
  li.fait span { color: var(--c-texte-doux); text-decoration: line-through; }
  li input[type='text'] { flex: 1; min-width: 0; }
  form { display: flex; gap: var(--e-2); }
  form input { flex: 1; min-width: 0; }
</style>
