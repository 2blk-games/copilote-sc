<script lang="ts">
  // Écran Commandes : l'installation HOSAS est-elle prête, et où est telle commande ?
  // Lecture seule : l'app ne modifie jamais les commandes du jeu.
  import { onMount } from 'svelte';
  import { Tuile, Pastille } from '@copilote/ui';
  import { api, type EtatCommandes } from '../lib/api';
  import { chercher, estVide, lireEntree, nomAction, nomCarte, paquetCommandes } from '../lib/commandes';

  const CLE_REF = 'copilote.commandes.reference';
  let e = $state<EtatCommandes | null>(null);
  let charge = $state(false);
  let q = $state('');
  let reference = $state<Record<string, string> | null>(JSON.parse(localStorage.getItem(CLE_REF) ?? 'null'));

  async function verifier() {
    charge = true;
    try { e = await api.etatCommandes(); } finally { charge = false; }
  }
  onMount(verifier);

  const liaisons = $derived(new Map((e?.profil.liaisons ?? []).map((l) => [`${l.carte}/${l.action}`, l.entree])));
  const vjoy = $derived((e?.profil.peripheriques ?? []).filter((p) => p.genre === 'joystick' && /vjoy/i.test(p.produit)));
  const resultats = $derived(chercher(q, liaisons));
  const ecarts = $derived.by(() => {
    if (!reference || !e) return [];
    const cles = new Set([...Object.keys(reference), ...liaisons.keys()]);
    return [...cles].filter((k) => (reference![k] ?? '') !== (liaisons.get(k) ?? '')).map((k) => ({ k, avant: reference![k] ?? '', maintenant: liaisons.get(k) ?? '' }));
  });
  function memoriser() {
    reference = Object.fromEntries(liaisons);
    localStorage.setItem(CLE_REF, JSON.stringify(reference));
  }
  function libelle(k: string) {
    const a = paquetCommandes.actions.find((x) => `${x.carte}/${x.id}` === k);
    return a ? nomAction(a) : k;
  }

  type Ton = 'ok' | 'accent' | 'neutre';
  const controles = $derived<{ nom: string; ton: Ton; detail: string }[]>(e ? [
    { nom: 'Sticks Thrustmaster branchés', ...(e.materiel.sticksThrustmaster == null ? { ton: 'neutre', detail: 'Vérifiable seulement sous Windows' }
      : e.materiel.sticksThrustmaster >= 2 ? { ton: 'ok', detail: `${e.materiel.sticksThrustmaster} vus en USB` }
      : { ton: 'accent', detail: `${e.materiel.sticksThrustmaster} vu en USB sur 2 : rebranche le stick manquant` }) },
    { nom: 'Joystick Gremlin lancé', ...(e.materiel.gremlin == null ? { ton: 'neutre', detail: 'Vérifiable seulement sous Windows' }
      : e.materiel.gremlin ? { ton: 'ok', detail: 'En marche' } : { ton: 'accent', detail: 'Pas lancé : sans lui, les sticks vJoy ne bougent pas' }) },
    { nom: 'Le jeu voit les deux vJoy', ...(vjoy.length >= 2 ? { ton: 'ok', detail: vjoy.map((v) => `joystick ${v.instance}`).join(' et ') }
      : { ton: 'accent', detail: `${vjoy.length} vJoy dans les réglages du jeu (il en faut 2, en joystick 1 et 2)` }) },
    { nom: 'Commandes identiques à la référence', ...(!reference ? { ton: 'neutre', detail: 'Pas encore de référence : mémorise-la quand tout marche' }
      : ecarts.length ? { ton: 'accent', detail: `${ecarts.length} commande(s) changée(s)` } : { ton: 'ok', detail: 'Rien n\'a bougé' }) },
  ] : []);
</script>

<div class="grille">
  <Tuile etiquette="Installation des commandes">
    {#if !e}
      <span class="doux">{charge ? 'Vérification…' : ''}</span>
    {:else}
      {#if e.erreur}<Pastille ton="accent">{e.erreur}</Pastille>{/if}
      <ul class="controles">
        {#each controles as c (c.nom)}
          <li><Pastille ton={c.ton}>{c.ton === 'ok' ? 'OK' : c.ton === 'accent' ? 'À voir' : '—'}</Pastille><strong>{c.nom}</strong><span class="doux">{c.detail}</span></li>
        {/each}
      </ul>
      <div class="boutons">
        <button type="button" onclick={verifier} disabled={charge}>{charge ? 'Vérification…' : 'Vérifier à nouveau'}</button>
        <button type="button" onclick={memoriser} disabled={!e.profil.liaisons.length}>Mémoriser ces commandes comme référence</button>
      </div>
      {#if ecarts.length}
        <details>
          <summary>Voir les {ecarts.length} changement(s)</summary>
          <ul class="liste">
            {#each ecarts as x (x.k)}
              <li><strong>{libelle(x.k)}</strong> <span class="doux">{x.avant ? lireEntree(x.avant) : 'rien'} → {x.maintenant ? lireEntree(x.maintenant) : 'rien'}</span></li>
            {/each}
          </ul>
        </details>
      {/if}
    {/if}
  </Tuile>

  <Tuile etiquette="Trouver une commande">
    <input type="search" placeholder="Ex. : atterrissage, missile, éjecter, bouton 56…" bind:value={q} />
    {#if q.trim()}
      <ul class="liste resultats">
        {#each resultats as a (a.carte + a.id)}
          <li>
            <div><strong>{nomAction(a)}</strong> <span class="doux">· {nomCarte(a.carte)}</span></div>
            <div class="touches">
              {#each [liaisons.get(`${a.carte}/${a.id}`)] as lie}
                {#if lie !== undefined}
                  <Pastille ton={estVide(lie) ? 'neutre' : 'info'}>{estVide(lie) ? 'Retirée' : lireEntree(lie)}</Pastille>
                {/if}
              {/each}
              {#if a.clavier}<span class="doux">Défaut clavier : {a.clavier}</span>{/if}
              {#if a.souris}<span class="doux">Défaut souris : {a.souris}</span>{/if}
            </div>
          </li>
        {:else}
          <li class="doux">Rien trouvé.</li>
        {/each}
      </ul>
    {:else}
      <p class="doux">{paquetCommandes.actions.length} commandes du jeu ({paquetCommandes.version_jeu}). Les tiennes viennent de ton fichier de commandes : {e?.profil.liaisons.length ?? 0} réglées à la main.</p>
    {/if}
  </Tuile>
</div>

<style>
  .grille { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.3fr); gap: var(--e-4); align-items: start; }
  @media (max-width: 1100px) { .grille { grid-template-columns: 1fr; } }
  .controles, .liste { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: var(--e-3); }
  .controles li { display: grid; grid-template-columns: auto 1fr; gap: 2px var(--e-3); align-items: center; }
  .controles .doux { grid-column: 2; }
  .doux { color: var(--c-texte-doux); }
  .boutons { display: flex; gap: var(--e-2); flex-wrap: wrap; }
  button { min-height: 40px; padding: 0 var(--e-3); border-radius: var(--r-moyen); border: 1px solid var(--c-trait-fort); background: var(--c-surface); color: var(--c-texte); font: inherit; cursor: pointer; }
  input { min-height: 44px; padding: 0 var(--e-3); border-radius: var(--r-moyen); border: 1px solid var(--c-trait-fort); background: var(--c-fond); color: var(--c-texte); font: inherit; font-size: 1.05rem; }
  .resultats { max-height: 60vh; overflow: auto; }
  .resultats li { border-bottom: 1px solid var(--c-trait); padding-bottom: var(--e-2); }
  .touches { display: flex; gap: var(--e-3); flex-wrap: wrap; align-items: center; margin-top: 4px; }
</style>
