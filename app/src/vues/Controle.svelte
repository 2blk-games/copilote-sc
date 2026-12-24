<script lang="ts">
  // Paramètres › Après une mise à jour : chaque composant de l'app face à la version du jeu installée.
  import { onMount } from 'svelte';
  import { Alerte, Pastille, type Ton } from '@copilote/ui';
  import { bilan, phraseBilan, type Point, type StatutPoint } from '../lib/controle';
  import { controle } from '../lib/controle.svelte';
  import { aller } from '../lib/navigation.svelte';

  onMount(() => { void controle.verifier(); });

  const MOTS: Record<StatutPoint, string> = { ok: 'Vérifié', attente: 'En jouant', attention: 'À voir', casse: 'Ne répond plus' };
  const TONS: Record<StatutPoint, Ton> = { ok: 'ok', attente: 'neutre', attention: 'attention', casse: 'danger' };
  const EN_JEU = new Set(['journal', 'telemetrie', 'vaisseau', 'actions', 'missions', 'quantum', 'tenue']);
  // Ce qui demande quelque chose d'abord, sans changer l'ordre du reste.
  const RANG: Record<StatutPoint, number> = { casse: 0, attention: 1, ok: 2, attente: 2 };
  const trier = (l: Point[]) => [...l].sort((a, b) => RANG[a.statut] - RANG[b.statut]);
  const groupes = $derived([
    { nom: 'Sans lancer le jeu', points: trier(controle.points.filter((p) => !EN_JEU.has(p.id))) },
    { nom: 'En jouant', points: trier(controle.points.filter((p) => EN_JEU.has(p.id))) },
  ].filter((g) => g.points.length));
  const f = $derived(controle.faits);
  const heure = (ms: number) => new Date(ms).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
</script>

<p class="intro">Quand Star Citizen reçoit une mise à jour, même un petit correctif, le Copilote vérifie que ses composants répondent encore. Une partie se lit dans les fichiers du jeu, le reste se vérifie tout seul pendant ta première partie. Rien n'est envoyé au jeu.</p>

{#if controle.erreur}<div class="message"><Alerte>Le contrôle n'a pas pu se faire : {controle.erreur}</Alerte></div>{/if}

<section class="situation c-plaque" aria-label="Bilan du contrôle">
  <div>
    <span class="c-mot">Jeu installé</span>
    <span class="version">{f?.installe?.version ?? '–'}</span>
    {#if controle.nouvelle}<span class="doux">Avant : {f?.precedente}</span>{/if}
  </div>
  <p role="status">{controle.points.length ? phraseBilan(bilan(controle.points)) : controle.encours ? 'Contrôle en cours…' : ''}</p>
  <div class="gestes">
    <button type="button" disabled={controle.encours} onclick={() => controle.verifier()}>{controle.encours ? 'Contrôle en cours…' : 'Vérifier de nouveau'}</button>
    {#if controle.luLe}<span class="doux">Vérifié à {heure(controle.luLe)}</span>{/if}
  </div>
</section>

<div class="colonnes">
  {#each groupes as g (g.nom)}
    <section class="groupe" aria-label={g.nom}>
      <h2>{g.nom}</h2>
      <ul>
        {#each g.points as p (p.id)}
          <li>
            <div class="tete"><strong>{p.nom}</strong><Pastille ton={TONS[p.statut]}>{MOTS[p.statut]}</Pastille></div>
            <p>{p.resume}</p>
            {#if p.detail}<p class="doux">{p.detail}</p>{/if}
            {#if p.aller && p.statut !== 'ok'}<button type="button" class="lien" onclick={() => aller(p.aller!.module, p.aller!.vue)}>{p.aller.nom}</button>{/if}
          </li>
        {/each}
      </ul>
    </section>
  {/each}
</div>

<style>
  .intro { color: var(--c-texte-doux); max-width: 90ch; }
  .doux { color: var(--c-texte-doux); }
  .message { margin-bottom: var(--e-4); }
  .situation { display: flex; align-items: center; gap: var(--e-5); padding: var(--e-4) var(--e-5); margin-bottom: var(--e-4); }
  .situation > div:first-child { display: grid; gap: 2px; }
  .situation p { flex: 1; margin: 0; }
  .version { font-size: var(--t-titre, 24px); color: var(--c-texte-fort); font-variant-numeric: tabular-nums; white-space: nowrap; }
  .gestes { display: grid; gap: var(--e-2); justify-items: end; }
  .colonnes { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(520px, 100%), 1fr)); gap: var(--e-4); align-items: start; }
  .groupe { background: var(--plaque); box-shadow: var(--ombre-plaque); border-radius: var(--r-grand); padding: var(--e-4) var(--e-5); }
  h2 { font-size: var(--t-fort); margin: 0 0 var(--e-2); }
  ul { list-style: none; margin: 0; padding: 0; }
  li { padding: var(--e-3) 0; border-top: 1px solid var(--c-trait); }
  li p { margin: 4px 0 0; }
  .tete { display: flex; align-items: center; justify-content: space-between; gap: var(--e-3); }
  strong { font-weight: 600; color: var(--c-texte-fort); }
  li .lien { margin-top: var(--e-2); }
</style>
