<script lang="ts">
  // Le bilan d'une session : résultat, gain par heure, livre de comptes, ce qui a été fait.
  import { Tuile, formatDuree, formatEcart, formatNombre } from '@copilote/ui';
  import { avancementObjectif, bilan, lireMontant, resumeTexte, type Motif, type SessionJeu } from '@copilote/session';
  import { nomArticle } from '../lib/articles.svelte';
  import { lisible } from '../lib/journal';
  import { etat, horloge } from '../lib/etat.svelte';
  import { carnet, enregistrerCarnet } from '../lib/session.svelte';

  let { sessions, erreur, regardee = $bindable(null) }: { sessions: SessionJeu[]; erreur: string; /** Une partie à montrer, venue de l'historique. */ regardee?: SessionJeu | null } = $props();

  /** Début de la session regardée ; null = la dernière. */
  let choisie = $state<number | null>(null);
  let copie = $state(false);

  // Les sessions qui ont au moins un événement utile, de la plus récente à la plus ancienne.
  const recentes = $derived([...sessions].reverse().filter((s) => s.evenements.length > 1).slice(0, 12));
  const liste = $derived(regardee ? [...recentes.filter((s) => s.debut !== regardee!.debut), regardee].sort((a, b) => b.debut - a.debut) : recentes);
  const session = $derived(regardee ?? liste.find((s) => s.debut === choisie) ?? liste[0] ?? null);
  const courante = $derived(!!session && session.fin === null);
  const b = $derived(session ? bilan(session, horloge.maintenant) : null);
  // Sans changement de solde dans le journal (mode démo, télémétrie coupée), il reste l'écart vu en direct.
  const direct = $derived(etat.solde && etat.solde.debutSession !== null ? etat.solde.aUEC - etat.solde.debutSession : null);

  const MOTIFS: Record<Motif, string> = {
    mission: 'Missions', vente: 'Ventes de marchandise', achat: 'Achats de marchandise',
    boutique: 'Boutiques', recette: 'Autres recettes', depense: 'Autres dépenses',
  };
  const MOTIF_LIGNE: Record<Motif, string> = {
    mission: 'Mission', vente: 'Vente', achat: 'Achat de marchandise', boutique: 'Boutique', recette: 'Recette', depense: 'Dépense',
  };
  const parts = $derived.by(() => {
    if (!b) return [];
    const max = Math.max(1, ...Object.values(b.parMotif).map(Math.abs));
    return (Object.keys(MOTIFS) as Motif[]).filter((m) => b.parMotif[m] !== 0).map((m) => ({ m, v: b.parMotif[m], p: (Math.abs(b.parMotif[m]) / max) * 100 }));
  });

  // L'objectif d'épargne se mesure au solde d'aujourd'hui et au rythme de la session regardée.
  let reglerObjectif = $state(false);
  let nomObjectif = $state(carnet.objectif?.nom ?? '');
  let montantObjectif = $state(carnet.objectif ? String(carnet.objectif.montant) : '');
  const soldeActuel = $derived(etat.solde?.aUEC ?? b?.soldeFin ?? null);
  const objectif = $derived(carnet.objectif ? avancementObjectif(carnet.objectif.montant, soldeActuel, b?.parHeure ?? null) : null);
  function validerObjectif(e: SubmitEvent) {
    e.preventDefault();
    const montant = lireMontant(montantObjectif);
    carnet.objectif = montant > 0 ? { nom: nomObjectif.trim(), montant } : null;
    enregistrerCarnet();
    reglerObjectif = false;
  }
  const dureeObjectif = (h: number) => (h < 1 ? `${Math.max(1, Math.round(h * 60))} min` : h < 48 ? `${String(Math.round(h * 10) / 10).replace('.', ',')} h` : `${Math.round(h)} h`);

  const jour = (ms: number) => new Date(ms).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' });
  const heure = (ms: number) => new Date(ms).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  const ton = (n: number) => (n > 0 ? 'c-ton-ok' : n < 0 ? 'c-ton-danger' : '');

  async function copier() {
    if (!b) return;
    await navigator.clipboard.writeText(resumeTexte(b));
    copie = true;
    setTimeout(() => (copie = false), 2500);
  }
</script>

{#if !b}
  <div class="c-ecran-vide">
    {#if erreur}<h2>Journal illisible</h2><p>{erreur}</p>
    {:else}
      <h2>Pas encore de session dans le journal</h2>
      <p>Le bilan se remplit tout seul quand tu joues : l'app note chaque changement de ton solde, chaque mission et chaque achat. Il faut la télémétrie du jeu pour le solde.</p>
      {#if direct !== null}<p>Depuis le lancement : <b class={['c-n3', ton(direct)]}>{formatEcart(direct)}</b> <span class="c-unite">aUEC</span></p>{/if}
    {/if}
  </div>
{:else}
  <div class="haut">
    <label class="choix">
      <span class="c-legende">Session</span>
      <select value={session?.debut} onchange={(e) => { choisie = Number(e.currentTarget.value); regardee = null; }} aria-label="Session à regarder">
        {#each liste as s (s.debut)}
          <option value={s.debut}>{jour(s.debut)} à {heure(s.debut)}{s.fin === null ? ' · en cours' : ''}</option>
        {/each}
      </select>
    </label>
    <button type="button" class="petit" onclick={copier} title="Copie un résumé en texte, à coller où tu veux">{copie ? 'Résumé copié' : 'Copier le résumé'}</button>
  </div>

  {#if b.tronquee}<p class="partiel" role="status">Session incomplète : le journal est trop long pour être relu en entier et son début manque. Les chiffres ci-dessous sont partiels.</p>{/if}
  <div class="chiffres">
    <Tuile etiquette="Résultat" icone="solde" ton={courante ? 'voix' : 'neutre'}>
      <div><span class={['c-n1', ton(b.net)]}>{formatEcart(b.net)}</span><span class="c-unite">aUEC</span></div>
      <span class="c-legende">Recettes {formatNombre(b.recettes)} · dépenses {formatNombre(b.depenses)}</span>
    </Tuile>
    <Tuile etiquette="Par heure" icone="vitesse">
      <div><span class="c-n2">{b.parHeure === null ? '—' : formatEcart(b.parHeure)}</span><span class="c-unite">aUEC/h</span></div>
      <span class="c-legende">{b.parHeure === null ? 'Calculé après cinq minutes de jeu' : 'Dépenses déduites'}</span>
    </Tuile>
    <Tuile etiquette="Temps de jeu" icone="horloge">
      <div><span class="c-n2">{formatDuree(b.dureeS)}</span></div>
      <span class="c-legende">Depuis {heure(b.debut)}{courante ? '' : `, jusqu'à ${heure(b.fin)}`}</span>
    </Tuile>
    <Tuile etiquette="Missions" icone="contrat">
      <div><span class="c-n2">{b.missions.reussies}</span><span class="c-unite">réussie{b.missions.reussies > 1 ? 's' : ''}</span></div>
      <span class="c-legende">{b.contratsAcceptes} acceptée{b.contratsAcceptes > 1 ? 's' : ''}{b.missions.autres ? `, ${b.missions.autres} abandonnée${b.missions.autres > 1 ? 's' : ''} ou ratée${b.missions.autres > 1 ? 's' : ''}` : ''}</span>
    </Tuile>
    <Tuile etiquette="Solde" icone="solde">
      <div><span class="c-n2">{b.soldeFin === null ? '—' : formatNombre(b.soldeFin)}</span><span class="c-unite">aUEC</span></div>
      <span class="c-legende">{b.soldeDebut === null ? 'Solde non reçu du jeu' : `${formatNombre(b.soldeDebut)} au début`}</span>
    </Tuile>
  </div>

  <div class="bas">
    <Tuile etiquette="Livre de comptes" icone="journal" note={b.mouvements.length ? `${b.mouvements.length} mouvement${b.mouvements.length > 1 ? 's' : ''}` : null} nue>
      {#if b.mouvements.length}
        <div class="defile c-defile-bas">
          <table class="c-tableau">
            <thead><tr><th>Heure</th><th>Motif</th><th>Détail</th><th class="nombre">Montant</th><th class="nombre">Solde</th></tr></thead>
            <tbody>
              {#each [...b.mouvements].reverse() as m (m.ts_ms + ':' + m.solde)}
                <tr>
                  <td>{heure(m.ts_ms)}</td><td>{MOTIF_LIGNE[m.motif]}</td><td class="detail">{m.motif === 'boutique' && m.detail ? nomArticle(m.detail) : lisible(m.detail ?? '')}</td>
                  <td class={['nombre', ton(m.ecart)]}>{formatEcart(m.ecart)}</td><td class="nombre">{formatNombre(m.solde)}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      {:else}
        <p class="c-vide marge">Aucun changement de solde noté pendant cette session.</p>
      {/if}
    </Tuile>

    <div class="cote">
      <Tuile etiquette="D'où ça vient" icone="commerce">
        {#each parts as p (p.m)}
          <div class="part">
            <span>{MOTIFS[p.m]}</span><b class={ton(p.v)}>{formatEcart(p.v)}</b>
            <div class={['c-barre', p.v > 0 ? 'ok' : 'danger']} style:--p={p.p}><i></i></div>
          </div>
        {:else}<span class="c-vide">Rien gagné ni dépensé.</span>{/each}
        <span class="c-legende">Le jeu ne dit pas pourquoi le solde change : le motif est déduit de ce qui s'est passé au même moment dans le journal du jeu.</span>
      </Tuile>
      <Tuile etiquette="Objectif" icone="solde" note={carnet.objectif?.nom || null}>
        {#snippet outils()}<button type="button" class="petit" onclick={() => (reglerObjectif = !reglerObjectif)}>{reglerObjectif ? 'Annuler' : carnet.objectif ? 'Changer' : 'Fixer un objectif'}</button>{/snippet}
        {#if reglerObjectif}
          <form class="objectif" onsubmit={validerObjectif}>
            <input type="text" bind:value={nomObjectif} placeholder="Pour quoi ? Ex. : Prospector" maxlength="40" aria-label="Nom de l'objectif" />
            <input type="text" inputmode="numeric" bind:value={montantObjectif} placeholder="Prix en aUEC (vide = aucun)" aria-label="Montant de l'objectif en aUEC" />
            <button type="submit" class="principal">Valider</button>
          </form>
        {:else if carnet.objectif && objectif}
          <div class="part">
            <span>{objectif.atteint ? 'Tu as de quoi l\'acheter' : objectif.manque === null ? 'Solde non reçu du jeu' : `Il manque ${formatNombre(objectif.manque)} aUEC`}</span>
            <b>{formatNombre(carnet.objectif.montant)}</b>
            <div class={['c-barre', objectif.atteint && 'ok']} style:--p={objectif.part * 100}><i></i></div>
          </div>
          {#if objectif.heures !== null}<span class="c-legende">Environ {dureeObjectif(objectif.heures)} de jeu au rythme de cette session.</span>{/if}
        {:else}
          <span class="c-vide">Tu économises pour un vaisseau ou une armure ? Note son prix : l'app te dit ce qu'il manque et en combien de temps au rythme de la session.</span>
        {/if}
      </Tuile>
      <Tuile etiquette="Ce que tu as fait" icone="lieu">
        <dl>
          <dt>Sauts quantiques</dt><dd>{b.sauts}</dd>
          {#if b.missions.titres.length}<dt>Missions réussies</dt><dd>{[...new Set(b.missions.titres)].join(', ')}</dd>{/if}
          {#if b.plans.length}<dt>Plans reçus</dt><dd>{b.plans.join(', ')}</dd>{/if}
          {#if b.lieux.length}<dt>Lieux</dt><dd>{b.lieux.join(' › ')}</dd>{/if}
        </dl>
      </Tuile>
    </div>
  </div>
{/if}

<style>
  .partiel { margin: 0 0 var(--e-3); color: var(--c-attention-texte); }
  .haut { display: flex; align-items: end; justify-content: space-between; gap: var(--e-4); margin-bottom: var(--e-3); }
  .choix { display: flex; align-items: center; gap: var(--e-3); }
  .chiffres { display: grid; grid-template-columns: 1.5fr repeat(4, 1fr); gap: var(--e-3); }
  .chiffres :global(.c-n1) { font-size: 3.25rem; }
  .bas { display: grid; grid-template-columns: minmax(0, 1.55fr) minmax(0, 1fr); gap: var(--e-3); margin-top: var(--e-3); align-items: start; }
  .cote { display: flex; flex-direction: column; gap: var(--e-3); }
  .defile { max-height: calc(100 * var(--vh, 1vh) - 400px); min-height: 160px; overflow: auto; }
  .detail { color: var(--c-texte-doux); }
  .marge { padding: 0 16px 14px; margin: 0; }
  .part { display: grid; grid-template-columns: 1fr auto; gap: 4px var(--e-3); align-items: baseline; }
  .part b { font-variant-numeric: tabular-nums; font-weight: 600; }
  .part .c-barre { grid-column: 1 / -1; }
  .objectif { display: grid; grid-template-columns: 1fr 1fr auto; gap: var(--e-2); }
  .objectif input { min-width: 0; }
  dl { display: grid; grid-template-columns: auto 1fr; gap: 6px var(--e-4); margin: 0; }
  dt { color: var(--c-texte-doux); font-size: var(--t-petit); }
  dd { margin: 0; }
  @container (max-width: 1050px) { .chiffres { grid-template-columns: repeat(2, 1fr); } .bas { grid-template-columns: 1fr; } }
</style>
