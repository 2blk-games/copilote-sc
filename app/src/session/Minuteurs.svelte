<script lang="ts">
  // Minuteurs : raffinage en cours, vaisseau réclamé, rendez-vous, et le cycle des hangars exécutifs. Le joueur recopie la durée
  // affichée par le jeu ; l'app compte, même fermée, et annonce la fin.
  import { Onglets, Tuile, formatDuree } from '@copilote/ui';
  import Hangars from './Hangars.svelte';
  import { GENRES_MINUTEUR, creerMinuteur, etatMinuteur, lireDuree, trierMinuteurs, type GenreMinuteur, type Minuteur } from '@copilote/session';
  import { etat, horloge } from '../lib/etat.svelte';
  import { annoncesActives } from '../lib/voix-reglages.svelte';
  import { carnet, enregistrerCarnet, fermerAnnonce, nouvelId } from '../lib/session.svelte';

  let genre = $state<GenreMinuteur>('raffinage');
  let nom = $state('');
  let lieu = $state('');
  let duree = $state('');
  let lieuTouche = $state(false);

  // Le lieu proposé est celui où tu es : c'est là que le raffinage ou le vaisseau t'attendra.
  const ici = $derived(etat.lieu?.chemin[etat.lieu.chemin.length - 1] ?? '');
  $effect(() => { if (!lieuTouche) lieu = ici; });

  const secondes = $derived(lireDuree(duree));
  const liste = $derived(trierMinuteurs(carnet.minuteurs, horloge.maintenant));
  const finis = $derived(liste.filter((m) => m.fin <= horloge.maintenant).length);

  const AIDE: Record<GenreMinuteur, { nom: string; duree: string }> = {
    raffinage: { nom: 'Ex. : quantainium, 32 SCU', duree: 'Durée lue au terminal de raffinage' },
    vaisseau: { nom: 'Ex. : Prospector', duree: 'Durée lue au terminal des vaisseaux' },
    rendezvous: { nom: 'Ex. : départ en groupe', duree: 'Dans combien de temps' },
    autre: { nom: 'Ex. : location qui expire', duree: 'Durée' },
  };

  function lancer(e: SubmitEvent) {
    e.preventDefault();
    if (!secondes) return;
    carnet.minuteurs.push(creerMinuteur(nouvelId(), genre, nom, lieu, secondes, Date.now()));
    enregistrerCarnet();
    nom = '';
    duree = '';
  }
  function retirer(m: Minuteur) {
    carnet.minuteurs = carnet.minuteurs.filter((x) => x.id !== m.id);
    fermerAnnonce(m.id);
    enregistrerCarnet();
  }
  function viderFinis() {
    carnet.minuteurs = carnet.minuteurs.filter((m) => m.fin > Date.now());
    enregistrerCarnet();
  }
  const nomGenre = (g: GenreMinuteur) => GENRES_MINUTEUR.find((x) => x.id === g)?.nom ?? '';
  const quand = (ms: number) => {
    const d = new Date(ms);
    const memeJour = d.toDateString() === new Date(horloge.maintenant).toDateString();
    return (memeJour ? '' : d.toLocaleDateString('fr-FR', { weekday: 'long' }) + ' ') + 'à ' + d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  };
</script>

<div class="grille">
  <Tuile etiquette="Nouveau minuteur" icone="plus">
    <form onsubmit={lancer}>
      <Onglets nom="Genre de minuteur" choix={GENRES_MINUTEUR} actif={genre} onchoisir={(id: string) => (genre = id as GenreMinuteur)} />
      <label><span>Quoi</span><input type="text" bind:value={nom} placeholder={AIDE[genre].nom} maxlength="60" /></label>
      <label><span>Où</span><input type="text" bind:value={lieu} oninput={() => (lieuTouche = true)} placeholder="Lieu" maxlength="60" /></label>
      <label><span>{AIDE[genre].duree}</span>
        <input type="text" bind:value={duree} placeholder="1h30, 45 (minutes), 2j 4h, 1:30:00" aria-invalid={duree.trim() !== '' && !secondes} />
      </label>
      <div class="pied">
        <span class="c-legende">{secondes ? `Fin ${quand(horloge.maintenant + secondes * 1000)}` : duree.trim() ? 'Durée illisible' : ''}</span>
        <button type="submit" class="principal" disabled={!secondes}>Lancer</button>
      </div>
    </form>
    <span class="c-legende">
      Le jeu n'annonce pas la fin d'un raffinage ni le retour d'un vaisseau : recopie la durée qu'il affiche.
      {annoncesActives() ? 'La fin est dite à voix haute et affichée.' : 'La fin s\'affiche dans l\'app ; active les annonces dans Paramètres › Voix pour l\'entendre.'}
    </span>
  </Tuile>

  <div class="droite">
  <Tuile etiquette="En cours" icone="horloge" note={liste.length ? `${liste.length - finis} en cours${finis ? `, ${finis} fini${finis > 1 ? 's' : ''}` : ''}` : null}>
    {#snippet outils()}{#if finis}<button type="button" class="petit" onclick={viderFinis}>Retirer les finis</button>{/if}{/snippet}
    <ul>
      {#each liste as m (m.id)}
        {@render ligne(m, etatMinuteur(m, horloge.maintenant))}
      {:else}
        <li class="c-vide">Aucun minuteur. Lance-en un quand tu déposes du minerai à raffiner ou que tu réclames un vaisseau.</li>
      {/each}
    </ul>
  </Tuile>
  <div class="hangars"><Hangars /></div>
  </div>
</div>

{#snippet ligne(m: Minuteur, e: { restantS: number; part: number; fini: boolean })}
  <li class={{ fini: e.fini }}>
    <div class="tete">
      <span class="c-mot">{nomGenre(m.genre)}</span>
      <strong>{m.nom || nomGenre(m.genre)}</strong>
      {#if m.lieu}<span class="c-legende">{m.lieu}</span>{/if}
      <button type="button" class="petit" onclick={() => retirer(m)} aria-label="Retirer le minuteur {m.nom}">Retirer</button>
    </div>
    <div class="compte">
      <span class={['c-n2', e.fini && 'c-ton-ok']}>{e.fini ? 'Terminé' : formatDuree(e.restantS)}</span>
      <span class="c-legende">{e.fini ? `depuis ${formatDuree((horloge.maintenant - m.fin) / 1000)}` : `fin ${quand(m.fin)}`}</span>
    </div>
    <div class={['c-barre', e.fini && 'ok']} style:--p={e.part * 100}><i></i></div>
  </li>
{/snippet}

<style>
  .grille { display: grid; grid-template-columns: minmax(360px, 460px) minmax(0, 1fr); gap: var(--e-3); align-items: start; }
  .droite { display: flex; flex-direction: column; gap: var(--e-3); min-width: 0; }
  .hangars { container-type: inline-size; }
  form { display: flex; flex-direction: column; gap: var(--e-3); }
  label { display: flex; flex-direction: column; gap: 4px; color: var(--c-texte-doux); font-size: var(--t-petit); }
  input[aria-invalid='true'] { box-shadow: inset 0 0 0 1.5px var(--c-attention); }
  .pied { display: flex; align-items: center; justify-content: space-between; gap: var(--e-3); }
  ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: var(--e-3); }
  li:not(.c-vide) { display: flex; flex-direction: column; gap: 6px; padding: 10px 12px 12px; border-radius: var(--r-moyen); background: var(--c-voile); }
  li.fini { box-shadow: inset 0 0 0 1px rgba(111, 227, 176, 0.45); }
  .tete { display: flex; align-items: baseline; gap: var(--e-3); }
  .tete strong { color: var(--c-texte-fort); }
  .tete button { margin-left: auto; align-self: center; }
  .compte { display: flex; align-items: baseline; gap: var(--e-3); }
  @container (max-width: 900px) { .grille { grid-template-columns: 1fr; } }
</style>
