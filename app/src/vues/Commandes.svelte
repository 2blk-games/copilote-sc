<script lang="ts">
  // Écran Commandes : les deux sticks dessinés, ce que fait chaque bouton dans la situation et la
  // couche choisies, la recherche d'une action, les contrôles automatiques et les modifications.
  // L'app n'écrase rien : les modifications partent dans un nouveau profil que le joueur charge en jeu.
  import { onMount, untrack } from 'svelte';
  import { open } from '@tauri-apps/plugin-dialog';
  import { Icone, Onglets } from '@copilote/ui';
  import { contexteDe, lireEntree, nomAction, nomSource, NOMS_FACONS, faconDe, type Constat, type Liaison } from '@copilote/commandes';
  import { api } from '../lib/api';
  import { prendreFiche } from '../lib/demande.svelte';
  import { ecran, CONTEXTES, paquet } from '../commandes/etat.svelte';
  import Stick from '../commandes/Stick.svelte';
  import Detail from '../commandes/Detail.svelte';

  onMount(() => { if (!ecran.brut) ecran.charger(); });
  // Une action demandée par la recherche rapide : on la montre, et la liste dit si elle n'est pas sur les sticks.
  $effect(() => {
    if (!ecran.brut) return;
    const [, carte, action] = /^commande:([^/]+)\/(.+)$/.exec(prendreFiche('commandes') ?? '') ?? [];
    if (!action) return;
    untrack(() => {
      const a = paquet.actions.find((x) => x.carte === carte && x.id === action);
      if (a) ecran.q = nomAction(a);
      ecran.montrer(carte, action);
      liste = !ecran.ou(carte, action);
    });
  });

  const situations = [...CONTEXTES.map((c) => ({ id: c.id, nom: c.nom })), { id: 'tous', nom: 'Tout' }];
  const e = $derived(ecran.brut);
  const vjoy = $derived((e?.profil.peripheriques ?? []).filter((p) => p.genre === 'joystick' && /vjoy/i.test(p.produit)));

  type Ton = 'ok' | 'attention' | 'eteint';
  const voyants = $derived<{ nom: string; ton: Ton; detail: string }[]>(e ? [
    { nom: 'Sticks', ...(e.materiel.sticksThrustmaster == null ? { ton: 'eteint', detail: 'non vérifiable ici' }
      : e.materiel.sticksThrustmaster >= 2 ? { ton: 'ok', detail: 'les deux branchés' } : { ton: 'attention', detail: `${e.materiel.sticksThrustmaster} sur 2 branché` }) },
    { nom: 'Joystick Gremlin', ...(e.materiel.gremlin == null ? { ton: 'eteint', detail: 'non vérifiable ici' }
      : e.materiel.gremlin ? { ton: 'ok', detail: 'lancé' } : { ton: 'attention', detail: 'pas lancé : les sticks n\'envoient rien au jeu' }) },
    { nom: 'Profil Gremlin', ...(e.gremlin ? { ton: 'ok', detail: e.gremlin.nom } : { ton: 'attention', detail: 'introuvable' }) },
    { nom: 'Jeu', ...(vjoy.length >= 2 ? { ton: 'ok', detail: 'voit les deux vJoy' } : { ton: 'attention', detail: `voit ${vjoy.length} vJoy sur 2` }) },
  ] : []);

  // Recherche : la liste s'ouvre sous le champ ; choisir une action la montre sur le schéma.
  let champ = $state<HTMLInputElement>();
  let liste = $state(false);
  function montrer(carte: string, action: string) { ecran.montrer(carte, action); liste = false; }
  function clavier(ev: KeyboardEvent) {
    const cible = ev.target as HTMLElement;
    if (ev.key === '/' && !/^(INPUT|TEXTAREA|SELECT)$/.test(cible.tagName)) { ev.preventDefault(); champ?.select(); }
    if (ev.key === 'Escape') {
      if (ecran.pose) ecran.pose = null;
      else if (liste) liste = false;
      else if (ecran.selection) ecran.selection = null;
      else ecran.volet = null;
    }
  }
  const lieu = (carte: string, action: string) => {
    const s = ecran.ou(carte, action);
    return s ? `${nomSource(s)}${s.mode !== ecran.montage.modes[0].id ? ` · couche ${ecran.montage.modes.find((m) => m.id === s.mode)?.nom}` : ''}` : null;
  };

  async function choisirGremlin() {
    const f = await open({ title: 'Profil Joystick Gremlin', filters: [{ name: 'Profil Joystick Gremlin', extensions: ['xml'] }] });
    if (typeof f !== 'string') return;
    const { config } = await api.lireConfig();
    await api.enregistrerConfig({ ...config, profilGremlin: f });
    await ecran.charger();
  }

  // Profil à écrire
  const horodatage = () => new Date().toISOString().slice(0, 16).replace(/[-:]/g, '').replace('T', '_');
  let nomProfil = $state(`copilote_${horodatage()}`);
  const nomValide = $derived(/^[A-Za-z0-9_-]{1,40}$/.test(nomProfil));
  const nomLiaison = (l: Liaison) => { const a = paquet.actions.find((x) => x.carte === l.carte && x.id === l.action); return a ? nomAction(a) : l.action; };
  const facon = (l: Liaison) => NOMS_FACONS[faconDe(l, paquet.actions.find((x) => x.carte === l.carte && x.id === l.action), paquet)];
  function corriger(c: Constat) { if (c.correction) { ecran.ajouter(...c.correction); ecran.volet = 'modifs'; } }
  const cote = $derived(ecran.selection?.cote);
</script>

<svelte:window onkeydown={clavier} />

<div class="ecran">
  <header class="barre">
    <h1>Commandes</h1>
    <div class="recherche">
      <input bind:this={champ} type="search" placeholder="Trouver une action : train d'atterrissage, landing gear, missile…  ( / )"
        bind:value={ecran.q} onfocus={() => (liste = true)} oninput={() => (liste = true)} aria-label="Trouver une action" />
      {#if liste && ecran.q.trim()}
        <ul class="resultats">
          {#each ecran.resultats.slice(0, 12) as a (a.carte + a.id)}
            {const ou = $derived(lieu(a.carte, a.id))}
            <li><button type="button" onclick={() => montrer(a.carte, a.id)}>
              <strong>{nomAction(a)}</strong>
              <span class="c-legende">{contexteDe(a.carte)?.nom ?? a.carte}{a.nom_en && a.nom_en !== nomAction(a) ? ` · ${a.nom_en}` : ''}</span>
              <span class={['ou', { nulle: !ou }]}>{ou ?? 'Pas sur les sticks'}</span>
            </button></li>
          {:else}
            <li class="c-vide">Aucune action de ce nom dans le jeu {paquet.version_jeu}.</li>
          {/each}
          {#if ecran.resultats.length > 12}<li class="c-vide">{ecran.resultats.length - 12} autres : précise la recherche.</li>{/if}
        </ul>
      {/if}
    </div>
    <div class="outils">
      <button type="button" class={['bouton', { actif: ecran.volet === 'controles', alerte: ecran.problemes > 0 }]} onclick={() => { ecran.selection = null; ecran.volet = ecran.volet === 'controles' ? null : 'controles'; }}>
        <Icone nom="alerte" /> Contrôles{#if ecran.constats.length}<span class="compte">{ecran.problemes || ecran.constats.length}</span>{/if}
      </button>
      <button type="button" class={['bouton', { actif: ecran.volet === 'modifs', plein: ecran.modifs.length > 0 }]} onclick={() => { ecran.selection = null; ecran.volet = ecran.volet === 'modifs' ? null : 'modifs'; }}>
        <Icone nom="reglages" /> Modifications{#if ecran.modifs.length}<span class="compte">{ecran.modifs.length}</span>{/if}
      </button>
    </div>
    <div class="filtres">
      <div class="lot">
        <span class="c-mot">Situation</span>
        <Onglets nom="Situation de jeu" choix={situations} actif={ecran.contexte} onchoisir={(id) => (ecran.contexte = id)} />
      </div>
      {#if ecran.montage.modes.length > 1}
        <div class="lot">
          <span class="c-mot">Couche</span>
          <Onglets nom="Couche des sticks" choix={ecran.montage.modes} actif={ecran.mode} onchoisir={(id) => (ecran.mode = id)} />
        </div>
      {/if}
      <div class="lot">
        <span class="c-mot">Sticks</span>
        <Onglets nom="Sticks montrés" choix={[{ id: 'deux', nom: 'Les deux' }, { id: 'G', nom: 'Gauche' }, { id: 'D', nom: 'Droit' }]} actif={ecran.sticks} onchoisir={(id) => (ecran.sticks = id as 'deux' | 'G' | 'D')} />
      </div>
      <label class="libres"><input type="checkbox" bind:checked={ecran.libres} /> Montrer les commandes libres</label>
    </div>
  </header>

  {#if ecran.pose}
    <div class="bandeau pose" role="status">
      <span>Clique le bouton qui doit recevoir <strong>{ecran.pose.nom}</strong>. Change de couche si besoin.</span>
      <button type="button" onclick={() => (ecran.pose = null)}>Annuler</button>
    </div>
  {/if}
  {#each ecran.erreurs as err, i (i)}<div class="bandeau erreur" role="alert">{err}</div>{/each}
  {#if e && !e.gremlin}
    <div class="bandeau" role="status">
      <span>Profil Joystick Gremlin introuvable : les boutons sont montrés comme si les sticks parlaient directement au jeu.</span>
      <button type="button" onclick={choisirGremlin}>Choisir le fichier du profil</button>
    </div>
  {/if}
  {#if ecran.ecrit}
    <div class="bandeau fait" role="status">
      <span><strong>Profil « {ecran.ecrit.nom} » écrit.</strong> Dans le jeu : Options, onglet des commandes (Keybindings), puis Profils de contrôle (Control Profiles) en bas de l'écran. Choisis « {ecran.ecrit.nom} » et applique-le aux joysticks 1 et 2. Tes commandes d'avant sont sauvegardées.</span>
      <button type="button" onclick={() => (ecran.ecrit = null)}>Compris</button>
    </div>
  {/if}

  <div class="scene">
    <div class="defile">
      {#if !e}
        <p class="c-vide attente">{ecran.charge ? 'Lecture de tes commandes…' : ''}</p>
      {:else}
        <div class={['sticks', { seul: ecran.sticks !== 'deux' }]}>
          {#if ecran.sticks !== 'D'}<Stick cote="G" />{/if}
          {#if ecran.sticks !== 'G'}<Stick cote="D" />{/if}
        </div>
      {/if}
    </div>

    {#if ecran.selection}
      <div class={['tiroir', cote === 'D' ? 'gauche' : 'droite']}><Detail /></div>
    {:else if ecran.volet}
      <div class="tiroir droite">
        <aside class="volet">
          <header>
            <h2>{ecran.volet === 'controles' ? 'Contrôles automatiques' : 'Modifications en attente'}</h2>
            <button type="button" class="fermer" aria-label="Fermer" onclick={() => (ecran.volet = null)}><Icone nom="fermer" /></button>
          </header>
          <div class="corps">
            {#if ecran.volet === 'controles'}
              {#if ecran.profils.length}
                <label class="champ">Comparer le jeu au profil
                  <select value={ecran.reference ?? ''} onchange={(ev) => ecran.choisirReference(ev.currentTarget.value)}>
                    <option value="">aucun</option>
                    {#each ecran.profils as p (p.nom)}<option value={p.nom}>{p.nom}</option>{/each}
                  </select>
                </label>
              {/if}
              {#each ecran.constats as c, i (i)}
                <details class={['constat', c.gravite]}>
                  <summary><span class={['c-point', c.gravite === 'probleme' ? 'danger' : 'attention']}></span>{c.titre}</summary>
                  <p>{c.detail}</p>
                  {#if c.liaisons.length}
                    <ul>
                      {#each c.liaisons as l, j (j)}
                        <li><button type="button" onclick={() => montrer(l.carte, l.action)}><strong>{nomLiaison(l)}</strong>
                          <span class="c-legende">{contexteDe(l.carte)?.nom ?? l.carte} · {lireEntree(l.entree)} · {facon(l)}</span></button></li>
                      {/each}
                    </ul>
                  {/if}
                  {#if c.correction}<button type="button" onclick={() => corriger(c)}>{c.genre === 'disparue' ? 'Les retirer du prochain profil' : 'Les remettre dans le prochain profil'}</button>{/if}
                </details>
              {:else}
                <p class="c-vide">Rien à signaler : toutes tes commandes existent en {paquet.version_jeu} et partent bien d'un bouton.</p>
              {/each}
            {:else}
              {#each ecran.modifs as m, i (i)}
                <div class="modif">
                  <div>
                    <strong>{ecran.nomModif(m)}</strong>
                    <span class="c-legende">{contexteDe(m.carte)?.nom ?? m.carte} · {m.type === 'lier' ? `posée sur ${lireEntree(m.entree)}${m.multiTap === 2 || m.activation === 'double_tap' ? ', en double appui' : ''}` : m.type === 'retirer' ? 'retirée des sticks' : 'ligne supprimée'}</span>
                  </div>
                  <button type="button" class="petit" onclick={() => ecran.annuler(i)}>Annuler</button>
                </div>
              {:else}
                <p class="c-vide">Aucune modification. Clique un bouton du schéma pour déplacer, ajouter ou retirer une action.</p>
              {/each}
              {#if ecran.modifs.length}
                <div class="ecriture">
                  <label class="champ">Nom du nouveau profil
                    <input type="text" bind:value={nomProfil} maxlength="40" spellcheck="false" />
                  </label>
                  {#if !nomValide}<p class="c-ton-attention">Lettres, chiffres, tiret et tiret bas seulement.</p>{/if}
                  <button type="button" class="principal" disabled={!nomValide} onclick={() => ecran.ecrire(nomProfil).then(() => (nomProfil = `copilote_${horodatage()}`))}>Écrire le profil</button>
                  <p class="c-legende">L'app crée un nouveau fichier à côté de tes profils exportés et garde une copie de tes commandes actuelles. Elle ne change ni le fichier que le jeu applique ni Joystick Gremlin : c'est toi qui charges le profil en jeu.</p>
                  {#if ecran.erreurEcriture}<p class="c-ton-danger" role="alert">{ecran.erreurEcriture}</p>{/if}
                </div>
              {/if}
            {/if}
          </div>
        </aside>
      </div>
    {/if}
  </div>

  <footer class="pied">
    {#each voyants as v (v.nom)}
      <span class="voyant"><span class={['c-point', v.ton === 'ok' ? '' : v.ton]}></span><strong>{v.nom}</strong> {v.detail}</span>
    {/each}
    <span class="legende"><span class="trait accent"></span>sélection <span class="trait ok"></span>trouvé <span class="trait ambre"></span>change de couche</span>
    <button type="button" class="petit" onclick={() => ecran.charger()} disabled={ecran.charge}>{ecran.charge ? 'Lecture…' : 'Relire les fichiers'}</button>
  </footer>
</div>

<style>
  .ecran { display: flex; flex-direction: column; gap: var(--e-3); height: calc(100 * var(--vh, 1vh)); margin: calc(-1 * var(--page-haut)) calc(-1 * var(--page-cote)) calc(-1 * var(--page-bas)); padding: 20px 28px 0; min-height: 0; }
  .barre { display: grid; grid-template-columns: auto minmax(280px, 520px) 1fr; gap: 10px var(--e-4); align-items: center; }
  h1 { margin: 0 var(--e-2) 0 0; }
  .recherche { position: relative; }
  .recherche input { width: 100%; height: 40px; font-size: var(--t-corps); }
  .resultats { position: absolute; z-index: 30; left: 0; right: -120px; top: 44px; margin: 0; padding: 4px; list-style: none; max-height: calc(60 * var(--vh, 1vh)); overflow: auto; background: var(--c-opaque); border-radius: var(--r-grand); box-shadow: inset 0 0 0 1px var(--c-trait-fort), 0 18px 48px rgba(0, 0, 0, 0.55); }
  .resultats button { all: unset; box-sizing: border-box; cursor: pointer; display: grid; grid-template-columns: 1fr auto; gap: 1px 14px; width: 100%; padding: 8px 10px; border-radius: var(--r-moyen); }
  .resultats button:hover, .resultats button:focus-visible { background: var(--c-voile-fort); }
  .resultats strong { font-weight: 500; color: var(--c-texte-fort); }
  .resultats .c-legende { grid-column: 1; }
  .resultats .ou { grid-column: 2; grid-row: 1 / span 2; align-self: center; font-size: var(--t-mini); color: var(--c-ok-texte); text-align: right; }
  .resultats .ou.nulle { color: var(--c-texte-discret); }
  .resultats .c-vide { padding: 8px 10px; }
  .outils { display: flex; gap: var(--e-2); justify-content: flex-end; }
  .bouton { display: inline-flex; align-items: center; gap: 8px; }
  .bouton :global(svg) { width: 16px; height: 16px; }
  .bouton.actif { box-shadow: inset 0 0 0 1px var(--c-accent); color: var(--c-accent-texte); }
  .compte { min-width: 20px; padding: 1px 6px; border-radius: var(--r-pilule); background: var(--c-voile-fort); font-size: var(--t-mini); font-weight: 600; text-align: center; font-variant-numeric: tabular-nums; }
  .bouton.alerte .compte { background: var(--c-danger); color: var(--c-sur-danger); }
  .bouton.plein .compte { background: var(--c-attention); color: var(--c-sur-attention); }
  .filtres { grid-column: 1 / -1; display: flex; flex-wrap: wrap; align-items: center; gap: 10px var(--e-5); }
  /* Un libellé ne quitte jamais ses onglets quand la ligne se replie. */
  .lot { display: flex; align-items: center; gap: 12px; }

  .bandeau { display: flex; align-items: center; justify-content: space-between; gap: var(--e-4); padding: 9px 14px; border-radius: var(--r-grand); background: var(--c-attention-fond); box-shadow: inset 0 0 0 1px rgba(255, 195, 90, 0.4); color: var(--c-attention-texte); font-size: var(--t-petit); }
  .bandeau.pose { background: var(--c-accent-fond); box-shadow: inset 0 0 0 1px rgba(var(--rvb-accent), 0.5); color: var(--c-accent-texte); }
  .bandeau.fait { background: var(--c-ok-fond); box-shadow: inset 0 0 0 1px rgba(111, 227, 176, 0.45); color: var(--c-ok-texte); }
  .bandeau.erreur { background: var(--c-danger-fond); box-shadow: inset 0 0 0 1px rgba(255, 107, 132, 0.45); color: var(--c-danger-texte); }
  .bandeau strong { color: var(--c-texte-fort); }
  .bandeau button { flex: none; }

  .scene { position: relative; flex: 1; min-height: 0; }
  .defile { height: 100%; overflow: auto; }
  .sticks { display: grid; grid-template-columns: 1fr 1fr; gap: 0 28px; min-width: 1380px; padding-bottom: var(--e-4); }
  .sticks.seul { grid-template-columns: minmax(0, 1180px); justify-content: center; min-width: 760px; }
  .libres { display: inline-flex; align-items: center; gap: 8px; margin-left: auto; font-size: var(--t-legende); color: var(--c-texte-doux); cursor: pointer; }
  .attente { padding: var(--e-6); }
  .tiroir { position: absolute; z-index: 20; top: 0; bottom: var(--e-3); right: 0; width: min(430px, 42%); }
  .tiroir.gauche { right: auto; left: 0; }

  .volet { display: flex; flex-direction: column; min-height: 0; height: 100%; background: var(--c-opaque); box-shadow: inset 0 0 0 1px var(--c-trait-fort), 0 18px 48px rgba(0, 0, 0, 0.5); border-radius: var(--r-grand); }
  .volet header { display: flex; align-items: center; justify-content: space-between; padding: 12px 16px; border-bottom: 1px solid var(--c-trait); }
  .volet h2 { margin: 0; font-size: var(--t-titre); font-weight: 600; color: var(--c-texte-fort); }
  .fermer { all: unset; cursor: pointer; display: grid; place-items: center; width: 32px; height: 32px; border-radius: var(--r-moyen); color: var(--c-texte-doux); }
  .fermer:hover, .fermer:focus-visible { background: var(--c-voile-fort); color: var(--c-texte-fort); }
  .volet .corps { overflow: auto; padding: 12px 16px 16px; display: flex; flex-direction: column; gap: var(--e-3); }
  .champ { display: flex; flex-direction: column; gap: 5px; font-size: var(--t-mini); color: var(--c-texte-doux); }
  .constat { border-radius: var(--r-moyen); box-shadow: inset 0 0 0 1px var(--c-trait); padding: 0 12px; }
  .constat summary { display: flex; align-items: center; gap: 10px; padding: 10px 0; cursor: pointer; font-size: var(--t-petit); font-weight: 500; color: var(--c-texte-fort); }
  .constat p { margin: 0 0 8px; font-size: var(--t-mini); color: var(--c-texte-doux); line-height: 1.45; }
  .constat ul { list-style: none; margin: 0 0 10px; padding: 0; }
  .constat li button { all: unset; box-sizing: border-box; cursor: pointer; display: flex; flex-direction: column; width: 100%; padding: 5px 8px; border-radius: var(--r-petit); }
  .constat li button:hover, .constat li button:focus-visible { background: var(--c-voile-fort); }
  .constat li strong { font-size: var(--t-mini); font-weight: 500; color: var(--c-texte-fort); }
  .constat > button { margin-bottom: 12px; }
  .modif { display: flex; align-items: center; gap: var(--e-2); padding-bottom: 10px; border-bottom: 1px solid var(--c-trait); }
  .modif > div { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 1px; }
  .modif strong { font-size: var(--t-petit); font-weight: 500; color: var(--c-texte-fort); }
  .petit { min-height: 28px; padding: 0 10px; font-size: var(--t-mini); }
  .ecriture { display: flex; flex-direction: column; gap: 10px; align-items: stretch; }
  .ecriture p { margin: 0; line-height: 1.45; }
  .principal { background: var(--c-accent); color: var(--c-sur-accent); font-weight: 600; box-shadow: none; }
  .principal:disabled { opacity: 0.45; }

  .pied { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 22px; min-height: 40px; margin: 0 -20px; padding: 4px 20px; border-top: 1px solid var(--c-trait); background: var(--c-rail); font-size: var(--t-mini); color: var(--c-texte-doux); }
  .voyant { display: inline-flex; align-items: center; gap: 7px; white-space: nowrap; }
  .voyant strong { font-weight: 600; color: var(--c-texte); }
  .legende { margin-left: auto; display: inline-flex; align-items: center; gap: 6px; }
  .trait { display: inline-block; width: 14px; height: 3px; border-radius: 2px; margin-left: 8px; }
  .trait.accent { background: var(--c-accent); }
  .trait.ok { background: var(--c-ok); }
  .trait.ambre { background: var(--c-attention); }
</style>
