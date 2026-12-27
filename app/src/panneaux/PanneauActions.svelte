<script lang="ts">
  // Actions officielles du jeu (TriggerGameAction du SDK). Règle de la licence : une action part
  // seulement quand le joueur appuie sur un bouton, jamais toute seule. Verrouillé par défaut :
  // il faut garder le cadenas appuyé 1 s pour déverrouiller (évite les appuis accidentels).
  // Il se reverrouille après 60 s sans appui.
  // Le menu : les familles à gauche (avec leur picto et leur nombre d'actions), les actions à droite,
  // nommées en français d'après les textes du jeu, une recherche, et des favoris gardés sur ce PC.
  import { Tuile, Alerte, fleches } from '@copilote/ui';
  import { etat } from '../lib/etat.svelte';
  import { FAMILLES, filtrerActions, preparerActions, type ActionMenu } from '../lib/actions';
  import { commande, envoyer as envoyerAction, suivreActions } from '../lib/commande.svelte';
  import Verrou from '../composants/Verrou.svelte';
  import { CLE_FAVORIS, FAVORIS_CHANGES } from '../lib/telephone.svelte';

  // Pictos des familles : tracés au trait, dessinés pour l'app.
  const PICTOS: Record<string, string> = {
    favoris: 'M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.8z',
    vol: 'M12 3l7 17-7-4-7 4z',
    energie: 'M13 3L5 13.5h6L10 21l9-11h-6.5z',
    combat: 'M12 4v4M12 16v4M4 12h4M16 12h4M12 6.5a5.5 5.5 0 1 0 0 11a5.5 5.5 0 1 0 0-11',
    ciblage: 'M12 12L18 6M12 3.5a8.5 8.5 0 1 0 8.5 8.5M12 8a4 4 0 1 0 4 4',
    metiers: 'M4 20L14.5 9.5M9 5c4-1.5 8 .5 10.5 5.5M12.5 7.5l4 4',
    bord: 'M4 5.5h16v10H4zM9 19.5h6M12 15.5v4',
    pied: 'M12 3.5a2.2 2.2 0 1 0 0 4.4a2.2 2.2 0 1 0 0-4.4M8 21l1.5-6-1.5-4.5 4-1.5 4 1.5-1.5 4.5L16 21M12 15v6',
    sol: 'M3.5 14.5l2-5.5h10l5 3v2.5zM7.5 14.5a2 2 0 1 0 0 4a2 2 0 1 0 0-4M16.5 14.5a2 2 0 1 0 0 4a2 2 0 1 0 0-4',
    vue: 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM12 9.3a2.7 2.7 0 1 0 0 5.4a2.7 2.7 0 1 0 0-5.4',
    social: 'M4 5h16v10.5h-8.5L7 19.5v-4H4z',
    autres: 'M6 12h.01M12 12h.01M18 12h.01',
  };

  let recherche = $state('');
  let familleChoisie = $state<string | null>(null);

  // Favoris : gardés sur ce PC, par identifiant d'action, et partagés avec le téléphone relié.
  let favoris = $state<string[]>(lireFavoris());
  function lireFavoris(): string[] {
    try {
      const f = JSON.parse(localStorage.getItem(CLE_FAVORIS) ?? '[]');
      return Array.isArray(f) ? f.filter((x) => typeof x === 'string') : [];
    } catch {
      return [];
    }
  }
  function basculerFavori(nom: string) {
    favoris = favoris.includes(nom) ? favoris.filter((f) => f !== nom) : [...favoris, nom];
    localStorage.setItem(CLE_FAVORIS, JSON.stringify(favoris));
    window.dispatchEvent(new Event(FAVORIS_CHANGES));
  }

  // La liste des actions que le jeu accepte, et le verrou, sont communs à toute l'app (lib/commande).
  $effect(suivreActions);

  const menu = $derived(preparerActions(commande.actions));
  const familles = $derived([
    { id: 'favoris', nom: 'Favoris', nombre: menu.filter((a) => favoris.includes(a.nom)).length },
    ...FAMILLES.map((f) => ({ id: f.id, nom: f.nom, nombre: menu.filter((a) => a.famille === f.id).length })).filter((f) => f.nombre > 0),
  ]);
  // Sans choix du joueur : les favoris s'il y en a, sinon la première famille qui a des actions.
  const famille = $derived(
    familleChoisie && familles.some((f) => f.id === familleChoisie) ? familleChoisie : familles[0].nombre > 0 ? 'favoris' : familles[1]?.id ?? 'favoris',
  );
  const visibles = $derived(
    recherche.trim() ? filtrerActions(menu, recherche) : famille === 'favoris' ? menu.filter((a) => favoris.includes(a.nom)) : menu.filter((a) => a.famille === famille),
  );
  const groupes = $derived.by(() => {
    const m = new Map<string, ActionMenu[]>();
    for (const a of visibles) m.set(a.groupe, [...(m.get(a.groupe) ?? []), a]);
    return [...m.entries()];
  });

  const envoyer = (a: ActionMenu) => envoyerAction(a.nom);
  const retours = $derived(commande.retours);
  const deverrouille = $derived(commande.deverrouille);
</script>

<Tuile etiquette="Actions" icone="actions">
  {#if !etat.actionsDisponibles}
    <Alerte>Le jeu n'accepte pas encore d'actions. Dans le jeu : Options › Comms, FOIP, VR &amp; Head Tracking › active « Game Telemetry » et « Game Telemetry Actions ». Ou essaie la démo.</Alerte>
  {:else}
    <div class="haut">
      <input type="search" class="recherche" placeholder="Chercher une action : phares, train, portes…" aria-label="Chercher une action" bind:value={recherche} />
      <Verrou />
    </div>

    <div class="menu">
      <nav aria-label="Familles d'actions" {@attach fleches}>
        {#each familles as f (f.id)}
          <button type="button" class={{ famille: true, choisie: !recherche.trim() && f.id === famille }} aria-pressed={!recherche.trim() && f.id === famille}
            onclick={() => { familleChoisie = f.id; recherche = ''; }}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d={PICTOS[f.id] ?? PICTOS.autres} /></svg>
            <span>{f.nom}</span>
            <b>{f.nombre}</b>
          </button>
        {/each}
      </nav>

      <div class="liste c-defile">
        {#if recherche.trim()}<p class="titre-liste">{visibles.length} action{visibles.length > 1 ? 's' : ''} pour « {recherche.trim()} »</p>{/if}
        {#each groupes as [groupe, liste] (groupe)}
          <section>
            <h3>{groupe}</h3>
            <div class="grille">
              {#each liste as a (a.nom)}
                <div class={['action', { envoyee: retours[a.nom]?.ok, refusee: retours[a.nom] && !retours[a.nom].ok, verrouillee: !deverrouille }]}>
                  <button type="button" class="lancer" onclick={() => envoyer(a)}>
                    <span class="libelle">{a.libelle}</span>
                    {#if retours[a.nom]}<span class="retour" role="status">{retours[a.nom].texte}</span>
                    {:else if a.detail}<span class="detail">{a.detail}</span>{/if}
                  </button>
                  <button type="button" class={{ etoile: true, mise: favoris.includes(a.nom) }} aria-pressed={favoris.includes(a.nom)}
                    aria-label={favoris.includes(a.nom) ? `Retirer ${a.libelle} des favoris` : `Mettre ${a.libelle} en favori`} onclick={() => basculerFavori(a.nom)}>
                    <svg viewBox="0 0 24 24" aria-hidden="true"><path d={PICTOS.favoris} /></svg>
                  </button>
                </div>
              {/each}
            </div>
          </section>
        {:else}
          <p class="doux">
            {#if recherche.trim()}Aucune action ne correspond. Essaie un autre mot.
            {:else if famille === 'favoris'}Pas encore de favori. Touche l'étoile d'une action pour la garder ici.
            {:else}Le jeu n'a proposé aucune action pour l'instant.{/if}
          </p>
        {/each}
      </div>
    </div>
  {/if}
</Tuile>

<style>
  .haut { display: flex; align-items: center; gap: var(--e-3); flex-wrap: wrap; }
  .recherche { flex: 1 1 260px; min-width: 0; }
  svg { width: 22px; height: 22px; flex: none; fill: none; stroke: currentColor; stroke-width: 1.6; stroke-linecap: round; stroke-linejoin: round; }

  .menu { display: grid; grid-template-columns: minmax(200px, 250px) 1fr; gap: var(--e-5); margin-top: var(--e-2); flex: 1 1 320px; min-height: 0; }
  /* Les familles et les actions défilent chacune de leur côté : la recherche et le verrou restent en vue. */
  nav { display: flex; flex-direction: column; gap: 4px; min-height: 0; overflow: auto; }
  .famille { display: grid; grid-template-columns: auto 1fr auto; align-items: center; gap: 12px; min-height: 40px; padding: 0 12px; border-radius: var(--r-moyen); background: none; box-shadow: none; text-align: left; color: var(--c-texte); font-weight: 500; }
  .famille:hover { background: var(--c-voile); }
  .famille b { min-width: 2em; padding: 1px 7px; border-radius: var(--r-petit); background: var(--c-creux); color: var(--c-texte-doux); font-size: var(--t-legende); font-weight: 600; text-align: center; font-variant-numeric: tabular-nums; }
  /* La famille ouverte porte le voyant des listes de l'app : l'aplat glacier reste au bouton principal. */
  .famille.choisie { background: var(--c-accent-fond); box-shadow: inset 2px 0 0 var(--c-accent); color: var(--c-texte-fort); font-weight: 600; }
  .famille.choisie svg { color: var(--c-accent); }
  .famille.choisie b { background: rgba(var(--rvb-accent), 0.16); color: var(--c-accent-texte); }

  .liste { min-height: 0; overflow: auto; padding: 1px 6px 1px 1px; min-width: 0; display: flex; flex-direction: column; gap: var(--e-4); }
  .titre-liste { margin: 0; color: var(--c-texte-doux); }
  h3 { margin: 0 0 var(--e-2); font: inherit; font-size: var(--t-mini); font-weight: 600; letter-spacing: var(--capitales); text-transform: uppercase; color: var(--c-texte-doux); }
  .grille { display: grid; grid-template-columns: repeat(auto-fill, minmax(210px, 1fr)); gap: var(--e-2); }
  /* Une action : un grand bouton pour l'envoyer, une étoile à part pour la garder en favori. */
  .action { position: relative; display: flex; }
  .lancer { flex: 1; min-height: 56px; display: flex; flex-direction: column; align-items: flex-start; justify-content: center; gap: 2px; padding: 10px 46px 10px 16px; border-radius: var(--r-moyen); text-align: left; line-height: 1.2; white-space: normal; }
  .lancer:hover { box-shadow: inset 0 0 0 1px var(--c-accent); }
  .libelle { font-weight: 600; color: var(--c-texte-fort); }
  .detail, .retour { font-size: var(--t-legende); font-weight: 400; color: var(--c-texte-doux); }
  .verrouillee .libelle { color: var(--c-texte); }
  .envoyee .lancer { box-shadow: inset 0 0 0 1px var(--c-ok); background: var(--c-ok-fond); }
  .envoyee .retour { color: var(--c-ok); }
  .refusee .lancer { box-shadow: inset 0 0 0 1px var(--c-attention); }
  .refusee .retour { color: var(--c-attention-texte); }
  .etoile { position: absolute; top: 50%; right: 8px; transform: translateY(-50%); width: 34px; min-height: 34px; height: 34px; padding: 0; display: grid; place-items: center; border-radius: 50%; background: none; box-shadow: none; color: var(--c-texte-discret); }
  .etoile:hover { color: var(--c-accent-texte); background: var(--c-voile); }
  .etoile svg { width: 18px; height: 18px; }
  .etoile.mise { color: var(--c-accent); }
  .etoile.mise svg { fill: currentColor; }
  .doux { margin: 0; color: var(--c-texte-doux); }

  @container (max-width: 700px) {
    .menu { grid-template-columns: minmax(0, 1fr); grid-template-rows: auto minmax(0, 1fr); gap: var(--e-3); }
    nav { flex-direction: row; overflow-x: auto; }
    .famille { flex: none; grid-template-columns: auto auto auto; gap: 8px; min-height: 34px; padding: 0 10px; }
  }
</style>
