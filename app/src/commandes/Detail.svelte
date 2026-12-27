<script lang="ts">
  // Le volet d'une commande : tout ce qu'elle fait, couche par couche, et de quoi le changer.
  // Rien n'est écrit ici : chaque geste ajoute une modification en attente.
  import { NOMS_FACONS, SOLR2, contexteDe, lireEntree, nomAction, type ActionJeu, type Affectation, type Controle, type Partie } from '@copilote/commandes';
  import { chercher } from '@copilote/commandes';
  import { Icone } from '@copilote/ui';
  import { ecran, paquet } from './etat.svelte';
  import { duCopilote } from './copilote';

  const sel = $derived(ecran.selection!);
  const c = $derived<Controle>(SOLR2.find((x) => x.id === sel.controle)!);
  const nom = (a: Affectation) => (a.action ? nomAction(a.action) : a.liaison.action);

  /** Les couches où la commande sert, la couche affichée d'abord. */
  const couches = $derived(
    [...ecran.montage.modes].sort((a, b) => Number(b.id === ecran.mode) - Number(a.id === ecran.mode)).map((m) => ({
      ...m,
      parties: c.parties.map((p) => ({
        p, emissions: ecran.emissions(sel.cote, c, p, m.id), fonction: ecran.fonction(sel.cote, c, p, m.id),
        affectations: ecran.affectations(sel.cote, c, p, m.id),
      })).filter((x) => x.emissions.length || x.fonction),
    })).filter((m) => m.parties.length)
      // Une couche qui hérite de tout n'apprend rien : on ne garde que la couche affichée et celles qui diffèrent.
      .filter((m, i, t) => i === 0 || JSON.stringify(m.parties.map((x) => x.emissions)) !== JSON.stringify(t[0].parties.map((x) => x.emissions))),
  );

  // Ajout d'une action : recherche, puis choix de la façon d'appuyer.
  let ajout = $state<{ mode: string; partie: string } | null>(null);
  let q = $state('');
  let double = $state(false);
  const propositions = $derived(ajout ? chercher(q, paquet, ecran.liaisons, 12) : []);
  function ouvrirAjout(mode: string, p: Partie) { ajout = { mode, partie: p.id }; q = ''; double = false; }
  function ajouter(a: ActionJeu, entree: string) {
    ecran.lier(a.carte, a.id, entree, double ? { multiTap: 2 } : {});
    ajout = null;
  }
  function deplacer(a: Affectation) {
    ecran.pose = { carte: a.liaison.carte, action: a.liaison.action, nom: nom(a), activation: a.liaison.activation, multiTap: a.liaison.multiTap };
  }
  const ouEst = (a: ActionJeu) => {
    const l = ecran.liaisons.find((x) => x.carte === a.carte && x.action === a.id && /^js/.test(x.entree) && !/_$/.test(x.entree));
    return l ? lireEntree(l.entree) : null;
  };
  $effect(() => { void sel.controle; void sel.cote; ajout = null; });
</script>

<aside class="volet" aria-label="Détail de la commande">
  <header>
    <div>
      <span class="c-mot">Stick {sel.cote === 'G' ? 'gauche' : 'droit'}</span>
      <h2>{c.nom}</h2>
    </div>
    <button type="button" class="fermer" aria-label="Fermer" onclick={() => (ecran.selection = null)}><Icone nom="fermer" /></button>
  </header>

  <div class="corps">
    {#each couches as m (m.id)}
      <section>
        <h3>Couche {m.nom}{#if m.id === ecran.mode}<span class="c-legende"> · affichée</span>{/if}</h3>
        {#each m.parties as x (x.p.id)}
          <div class="partie">
            <div class="tete">
              <span class="glyphe">{x.p.glyphe}</span>
              <span class="quoi">{c.parties.length > 1 ? x.p.nom : 'appui'}</span>
              {#if x.emissions.length}<span class="entree">{x.emissions.map((e) => lireEntree(e.entree).replace('Joystick ', 'vJoy ') + (e.appui === 'long' ? ' (appui long)' : e.appui === 'court' ? ' (appui court)' : '')).join(', ')}</span>{/if}
            </div>
            {#if x.fonction?.modes.length}
              <p class="fonction">Joystick Gremlin : passe en couche {ecran.montage.modes.find((k) => k.id === x.fonction!.modes[0].cible)?.nom ?? x.fonction.modes[0].cible}{x.fonction.modes[0].temporaire ? ' tant que tu tiens' : ''}.</p>
            {:else if x.fonction?.souris}
              <p class="fonction">Joystick Gremlin : bouge la souris (vue libre), le jeu ne voit pas d'axe de joystick ici.</p>
            {/if}
            {#each duCopilote(x.emissions) as b (b.id)}<p class="fonction">Copilote : {b.nom}{b.geste === 'long' ? ' (tenir)' : ''}. Se change dans Paramètres.</p>{/each}
            {#each x.affectations as a, i (i)}
              <div class={['action', { change: ecran.changees.has(`${a.liaison.carte}/${a.liaison.action}`) }]}>
                <div class="texte">
                  <strong>{nom(a)}</strong>
                  <span class="c-legende">{contexteDe(a.liaison.carte)?.nom ?? a.liaison.carte} · {NOMS_FACONS[a.facon]}{a.appui === 'long' ? ' · appui long (Gremlin)' : a.appui === 'court' ? ' · appui court (Gremlin)' : ''}</span>
                </div>
                <button type="button" class="petit" onclick={() => deplacer(a)} title="Puis clique le bouton qui doit la recevoir">Déplacer</button>
                <button type="button" class="petit" onclick={() => ecran.ajouter({ type: 'retirer', carte: a.liaison.carte, action: a.liaison.action })}>Retirer</button>
              </div>
            {:else}
              {#if !x.fonction?.modes.length && !x.fonction?.souris && !duCopilote(x.emissions).length}<p class="c-vide">Rien dessus.</p>{/if}
            {/each}
            {const entree = $derived(x.emissions.find((e) => !e.macro)?.entree)}
            {#if entree}
              {#if ajout?.mode === m.id && ajout.partie === x.p.id}
                <div class="ajout">
                  <!-- svelte-ignore a11y_autofocus -->
                  <input type="search" placeholder="Nom de l'action, en français ou en anglais" bind:value={q} autofocus />
                  <label class="case"><input type="checkbox" bind:checked={double} /> En double appui</label>
                  {#if q.trim()}
                    <ul>
                      {#each propositions as a (a.carte + a.id)}
                        <li><button type="button" onclick={() => ajouter(a, entree)}>
                          <strong>{nomAction(a)}</strong>
                          <span class="c-legende">{contexteDe(a.carte)?.nom ?? a.carte}{ouEst(a) ? ` · aujourd'hui sur ${ouEst(a)} : elle sera déplacée` : ' · pas encore réglée'}</span>
                        </button></li>
                      {:else}
                        <li class="c-vide">Aucune action de ce nom.</li>
                      {/each}
                    </ul>
                  {/if}
                  <button type="button" class="petit" onclick={() => (ajout = null)}>Annuler</button>
                </div>
              {:else}
                <button type="button" class="ajouter" onclick={() => ouvrirAjout(m.id, x.p)}><Icone nom="plus" /> Ajouter une action</button>
              {/if}
            {/if}
          </div>
        {/each}
      </section>
    {/each}
    {const note = $derived(c.parties.map((p) => ecran.fonction(sel.cote, c, p)?.note).find(Boolean))}
    {#if note}
      <section class="note">
        <h3>Note de l'auteur du profil Joystick Gremlin</h3>
        <p lang="en">{note}</p>
      </section>
    {/if}
  </div>
</aside>

<style>
  .volet { display: flex; flex-direction: column; min-height: 0; height: 100%; background: var(--c-opaque); box-shadow: inset 0 0 0 1px var(--c-trait-fort), 0 18px 48px rgba(0, 0, 0, 0.5); border-radius: var(--r-grand); }
  header { display: flex; align-items: flex-start; justify-content: space-between; gap: var(--e-3); padding: 14px 16px 10px; border-bottom: 1px solid var(--c-trait); }
  h2 { margin: 2px 0 0; font-size: var(--t-titre); font-weight: 600; color: var(--c-texte-fort); }
  .fermer { all: unset; cursor: pointer; display: grid; place-items: center; width: 32px; height: 32px; border-radius: var(--r-moyen); color: var(--c-texte-doux); }
  .fermer:hover, .fermer:focus-visible { background: var(--c-voile-fort); color: var(--c-texte-fort); }
  .corps { overflow: auto; padding: 4px 16px 16px; display: flex; flex-direction: column; }
  section { padding: 12px 0; border-bottom: 1px solid var(--c-trait); }
  section:last-child { border-bottom: 0; }
  h3 { margin: 0 0 8px; font-size: var(--t-mini); font-weight: 600; letter-spacing: var(--capitales); text-transform: uppercase; color: var(--c-accent-texte); }
  h3 .c-legende { text-transform: none; letter-spacing: 0; font-weight: 400; }
  .partie { padding: 6px 0 8px; }
  .tete { display: flex; align-items: baseline; gap: 8px; margin-bottom: 4px; }
  .glyphe { width: 18px; text-align: center; color: var(--c-accent); font-weight: 600; }
  .quoi { font-size: var(--t-petit); color: var(--c-texte-fort); font-weight: 600; }
  .entree { margin-left: auto; font-size: 0.75rem; color: var(--c-texte-discret); font-variant-numeric: tabular-nums; text-align: right; }
  .fonction { margin: 2px 0 4px 26px; font-size: var(--t-mini); color: var(--c-attention-texte); }
  .c-vide { margin: 0 0 0 26px; font-size: var(--t-mini); }
  .action { display: flex; align-items: center; gap: 6px; margin-left: 26px; padding: 6px 0; border-top: 1px solid rgba(140, 185, 255, 0.08); }
  .action.change strong::after { content: ' · modifié'; color: var(--c-ok-texte); font-size: var(--t-mini); }
  .texte { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 1px; }
  .texte strong { font-size: var(--t-petit); font-weight: 500; color: var(--c-texte-fort); }
  .petit { min-height: 28px; padding: 0 9px; font-size: var(--t-mini); }
  .ajouter { all: unset; cursor: pointer; display: inline-flex; align-items: center; gap: 6px; margin: 4px 0 0 26px; font-size: var(--t-mini); color: var(--c-accent-texte); }
  .ajouter:hover, .ajouter:focus-visible { text-decoration: underline; }
  .ajouter :global(svg) { width: 14px; height: 14px; }
  .ajout { margin: 6px 0 0 26px; display: flex; flex-direction: column; gap: 8px; align-items: flex-start; }
  .ajout input[type='search'] { width: 100%; }
  .case { display: flex; align-items: center; gap: 8px; font-size: var(--t-mini); color: var(--c-texte); }
  .ajout ul { list-style: none; margin: 0; padding: 0; width: 100%; max-height: 260px; overflow: auto; box-shadow: inset 0 0 0 1px var(--c-trait); border-radius: var(--r-moyen); }
  .ajout li button { all: unset; box-sizing: border-box; cursor: pointer; display: flex; flex-direction: column; gap: 1px; width: 100%; padding: 7px 10px; }
  .ajout li button:hover, .ajout li button:focus-visible { background: var(--c-voile-fort); }
  .ajout li strong { font-size: var(--t-petit); font-weight: 500; color: var(--c-texte-fort); }
  .ajout li.c-vide { padding: 8px 10px; margin: 0; }
  .note p { margin: 0; font-size: var(--t-mini); color: var(--c-texte-doux); line-height: 1.45; }
</style>
