<script lang="ts">
  // « Historique » : les parties du journal sur des semaines ou des mois. Tout est calculé ici, sur ce PC.
  // Une partie jouée sans télémétrie compte ses heures, pas ses gains : ils sont dits inconnus.
  import { onMount } from 'svelte';
  import { Onglets, Tuile, formatDuree, formatEcart, formatJour, formatNombre } from '@copilote/ui';
  import {
    debutDe, decaler, dernierEvenement, enPartie, fusionner, GENRES_HISTORIQUE, horsSuivi, parties, pertesSuivies, rapports, records, totaliser, trancher, vaisseaux,
    type Ev, type Exploit, type Pas, type SessionJeu, type Totaux, type Tranche,
  } from '@copilote/session';
  import { api } from '../lib/api';
  import { etat, horloge } from '../lib/etat.svelte';
  import { lisible } from '../lib/journal';

  let { onouvrir }: { onouvrir: (s: SessionJeu) => void } = $props();

  let evenements = $state.raw<Ev[] | null>(null);
  let message = $state('');
  let relecture = $state(false);
  async function lireTout(depuis = 0) {
    const lus = await api.historiqueEvenements(GENRES_HISTORIQUE, depuis);
    evenements = fusionner(depuis ? (evenements ?? []) : [], lus);
  }
  onMount(() => {
    lireTout().catch((e) => { evenements = []; message = `Journal illisible : ${e}`; });
    // La partie en cours avance : on ne relit que la fin.
    const t = setInterval(() => { if (evenements) lireTout(Math.max(1, (evenements.at(-1)?.ts_ms ?? 0) - 60_000)).catch(() => {}); }, 60_000);
    return () => clearInterval(t);
  });
  async function importer() {
    relecture = true;
    message = '';
    try {
      const { fichiers, evenements: n } = await api.importerHistorique();
      await lireTout();
      message = n ? `${formatNombre(n)} événements retrouvés dans ${fichiers} anciens journaux du jeu.` : 'Rien de neuf dans les anciens journaux du jeu.';
    } catch (e) { message = `Anciens journaux illisibles : ${e}`; }
    relecture = false;
  }

  // Une minute suffit : l'horloge de l'app bat chaque seconde, et tout relire à ce rythme ne servirait à rien.
  const minute = $derived(Math.floor(horloge.maintenant / 60_000) * 60_000);
  const enCours = $derived(evenements ? enPartie(etat.contexte, etat.connexions.telemetrie, dernierEvenement(evenements), minute) : false);
  const toutes = $derived(parties(evenements ?? [], { maintenant: minute, enCours }));

  // ---- période
  const PERIODES = [{ id: 's4', nom: '4 semaines' }, { id: 's12', nom: '12 semaines' }, { id: 'm12', nom: '12 mois' }, { id: 'tout', nom: 'Tout' }];
  const CLE = 'copilote.historique.v1';
  const garde = (() => { try { return JSON.parse(localStorage.getItem(CLE) ?? '{}') as { periode?: string; mesure?: string }; } catch { return {}; } })();
  let periode = $state(PERIODES.some((p) => p.id === garde.periode) ? garde.periode! : 's12');
  const decoupe = $derived.by((): { pas: Pas; n: number } => {
    if (periode === 's4') return { pas: 'semaine', n: 4 };
    if (periode === 's12') return { pas: 'semaine', n: 12 };
    if (periode === 'm12') return { pas: 'mois', n: 12 };
    const premier = toutes[0]?.debut ?? minute;
    for (const pas of ['semaine', 'mois'] as const) {
      let n = 1;
      while (decaler(debutDe(premier, pas), pas, n) <= minute) n++;
      if (pas === 'mois' || n <= 16) return { pas, n };
    }
    return { pas: 'mois', n: 12 };
  });
  const tranches = $derived(trancher(toutes, decoupe.pas, decoupe.n, minute));
  const liste = $derived(tranches.flatMap((x) => x.parties));
  const total = $derived(totaliser(liste));
  /** La même durée juste avant, si l'on y a joué. */
  const avant = $derived.by(() => {
    if (periode === 'tout') return null;
    const debut = decaler(tranches[0].debut, decoupe.pas, -decoupe.n);
    // Un journal qui commence au milieu ferait passer une période à moitié connue pour une période creuse.
    if (!toutes.length || toutes[0].debut >= decaler(debut, decoupe.pas, 1)) return null;
    const p = toutes.filter((x) => x.debut >= debut && x.debut < tranches[0].debut);
    return p.length ? totaliser(p) : null;
  });
  const flotte = $derived(vaisseaux(liste));
  const gains = $derived(rapports(liste));
  const ailleurs = $derived(horsSuivi(liste));
  const exploits = $derived(records(liste));
  const suiviesDepuis = $derived(liste.find(pertesSuivies)?.debut ?? null);
  const pertesPartielles = $derived(liste.length > 0 && !pertesSuivies(liste[0]));

  // ---- graphique
  interface MesureVue { id: string; nom: string; lire: (t: Totaux) => number | null; dire: (n: number) => string; axe: (n: number) => string }
  const court = (n: number) => { const a = Math.abs(n), s = n < 0 ? '−' : ''; return a >= 1e6 ? `${s}${(a / 1e6).toFixed(a >= 1e7 ? 0 : 1).replace('.', ',').replace(',0', '')} M` : a >= 1000 ? `${s}${Math.round(a / 1000)} k` : `${s}${Math.round(a)}`; };
  const MESURES: MesureVue[] = [
    { id: 'heures', nom: 'Heures', lire: (t) => t.dureeS / 3600, dire: (n) => formatDuree(n * 3600), axe: (n) => `${String(Math.round(n * 10) / 10).replace('.', ',')} h` },
    { id: 'gains', nom: 'Gains', lire: (t) => t.net, dire: (n) => `${formatEcart(n)} aUEC`, axe: court },
    { id: 'horaire', nom: 'Gain par heure', lire: (t) => t.parHeure, dire: (n) => `${formatEcart(n)} aUEC/h`, axe: court },
    { id: 'pertes', nom: 'Pertes', lire: (t) => t.morts + t.perdus, dire: (n) => `${n} perte${n > 1 ? 's' : ''}`, axe: (n) => String(n) },
  ];
  let mesure = $state(MESURES.some((m) => m.id === garde.mesure) ? garde.mesure! : 'heures');
  $effect(() => { const v = JSON.stringify({ periode, mesure }); try { localStorage.setItem(CLE, v); } catch { /* refusé : le choix vit le temps de l'écran */ } });
  const m = $derived(MESURES.find((x) => x.id === mesure)!);
  const barres = $derived(tranches.map((x) => { const t = totaliser(x.parties); return { ...x, t, v: !x.parties.length ? 0 : mesure === 'pertes' && !x.parties.some(pertesSuivies) ? null : m.lire(t) }; }));
  /** Un pas d'axe rond : 1, 2 ou 5 fois une puissance de dix. */
  function pasRond(brut: number) { const p = 10 ** Math.floor(Math.log10(brut)); return [1, 2, 5, 10].map((k) => k * p).find((k) => k >= brut)!; }
  const echelle = $derived.by(() => {
    const v = barres.map((b) => b.v ?? 0);
    const haut = Math.max(0, ...v), bas = Math.min(0, ...v);
    let pas = pasRond(Math.max(1e-9, haut - bas) / 4 || 1);
    if (mesure === 'pertes') pas = Math.max(1, pas);
    if (haut === 0 && bas === 0) return { haut: mesure === 'pertes' ? 1 : pas, bas: 0, lignes: [0] };
    const h = Math.ceil(haut / pas - 1e-9) * pas, b = Math.floor(bas / pas + 1e-9) * pas;
    return { haut: h, bas: b, lignes: Array.from({ length: Math.round((h - b) / pas) + 1 }, (_, i) => b + i * pas) };
  });
  const y = (v: number) => ((echelle.haut - v) / (echelle.haut - echelle.bas)) * 100;

  let choisie = $state<number | null>(null);
  const ouverte = $derived<Tranche | null>(barres.find((b) => b.debut === choisie && b.parties.length) ?? barres.filter((b) => b.parties.length).at(-1) ?? null);
  const nomTranche = (b: { debut: number; fin: number }, long = false) => {
    if (decoupe.pas === 'mois') return new Date(b.debut).toLocaleDateString('fr-FR', long ? { month: 'long', year: 'numeric' } : { month: 'short' });
    return long ? `semaine du ${formatJour(b.debut)}` : formatJour(b.debut).replace(/ \d{4}$/, '');
  };
  const dire = (b: (typeof barres)[number]) => !b.parties.length ? 'pas joué' : b.v === null ? (mesure === 'pertes' ? 'pertes pas encore suivies' : mesure === 'horaire' && b.t.net !== null ? 'trop court pour une moyenne' : 'gains inconnus, pas de télémétrie') : m.dire(b.v);
  const detail = (t: Totaux) => [`${t.parties} partie${t.parties > 1 ? 's' : ''}`, formatDuree(t.dureeS), t.net === null ? 'gains inconnus' : `${formatEcart(t.net)} aUEC`, t.morts ? `${t.morts} mort${t.morts > 1 ? 's' : ''}` : '', t.perdus ? `${t.perdus} vaisseau${t.perdus > 1 ? 'x' : ''} perdu${t.perdus > 1 ? 's' : ''}` : ''].filter(Boolean);
  /** Une étiquette sur deux ou trois quand les barres sont serrées ; la dernière toujours. */
  const saut = $derived(Math.ceil(barres.length / 12));

  // ---- textes
  const ton = (n: number | null) => (n === null ? '' : n > 0 ? 'c-ton-ok' : n < 0 ? 'c-ton-danger' : '');
  const jour = (ms: number) => new Date(ms).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' });
  const heure = (ms: number) => new Date(ms).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  const s = (n: number) => (n > 1 ? 's' : '');
  const NOM_PERIODE: Record<string, string> = { s4: 'les 4 semaines d\'avant', s12: 'les 12 semaines d\'avant', m12: 'les 12 mois d\'avant' };
  const RECORDS: Record<Exploit['id'], { nom: string; dire: (n: number) => string }> = {
    gain: { nom: 'Meilleure partie', dire: (n) => `${formatEcart(n)} aUEC` },
    horaire: { nom: 'Meilleur gain par heure', dire: (n) => `${formatEcart(n)} aUEC/h` },
    coup: { nom: 'Plus gros gain d\'un coup', dire: (n) => `${formatEcart(n)} aUEC` },
    longue: { nom: 'Plus longue partie', dire: formatDuree },
    missions: { nom: 'Le plus de missions', dire: (n) => `${n} réussie${s(n)}` },
    saut: { nom: 'Plus long saut', dire: formatDuree },
    survie: { nom: 'Plus long temps sans mourir', dire: (n) => `${formatDuree(n)} de jeu` },
  };
</script>

<div class="haut">
  <Onglets nom="Période" choix={PERIODES} actif={periode} onchoisir={(id: string) => { periode = id; choisie = null; }} />
  <span class="c-legende dit" role="status">{message}</span>
  <button type="button" class="petit" onclick={importer} disabled={relecture} title="Relit les journaux que le jeu a gardés de tes parties d'avant le Copilote : heures, missions et vaisseaux, sans les gains">{relecture ? 'Lecture…' : 'Relire les anciens journaux du jeu'}</button>
</div>

{#if evenements && !toutes.length}
  <div class="c-ecran-vide"><h2>Pas encore de partie dans le journal</h2><p>Joue avec le Copilote ouvert, ou relis les anciens journaux du jeu : les parties d'avant apparaissent avec leurs heures et leurs missions.</p></div>
{:else if evenements}
  <div class="chiffres">
    <Tuile etiquette="Temps de jeu" icone="horloge">
      <div><span class="c-n1">{formatDuree(total.dureeS)}</span></div>
      <span class="c-legende">{total.parties} partie{s(total.parties)}{avant ? `, contre ${formatDuree(avant.dureeS)} ${NOM_PERIODE[periode]}` : ''}</span>
    </Tuile>
    <Tuile etiquette="Gains" icone="solde">
      <div><span class={['c-n2', ton(total.net)]}>{total.net === null ? 'Inconnus' : formatEcart(total.net)}</span>{#if total.net !== null}<span class="c-unite">aUEC</span>{/if}</div>
      <span class="c-legende">{total.sansSolde ? `${total.sansSolde} partie${s(total.sansSolde)} sans télémétrie : gains inconnus, non comptés` : avant && avant.net !== null ? `contre ${formatEcart(avant.net)} avant` : 'Dépenses déduites'}</span>
    </Tuile>
    <Tuile etiquette="Par heure" icone="vitesse">
      <div><span class="c-n2">{total.parHeure === null ? '–' : formatEcart(total.parHeure)}</span><span class="c-unite">aUEC/h</span></div>
      <span class="c-legende">{total.parHeure === null ? 'Il faut une demi-heure suivie' : avant && avant.parHeure !== null ? `contre ${formatEcart(avant.parHeure)} avant` : 'Sur les parties au solde connu'}</span>
    </Tuile>
    <Tuile etiquette="Missions" icone="contrat">
      <div><span class="c-n2">{total.missions}</span><span class="c-unite">réussie{s(total.missions)}</span></div>
      <span class="c-legende">{total.sauts} saut{s(total.sauts)} quantique{s(total.sauts)}</span>
    </Tuile>
    <Tuile etiquette="Pertes" icone="alerte">
      <div><span class="c-n2">{total.morts}</span><span class="c-unite">mort{s(total.morts)}</span> <span class="c-n2 suite">{total.perdus}</span><span class="c-unite">vaisseau{total.perdus > 1 ? 'x' : ''}</span></div>
      <span class="c-legende">{!liste.length ? '' : suiviesDepuis === null ? 'Pas encore suivies sur cette période' : pertesPartielles ? `Suivies depuis le ${formatJour(suiviesDepuis)}` : 'Rejoue-les dans Pertes'}</span>
    </Tuile>
  </div>

  <div class="milieu">
    <div class="gauche">
    <Tuile etiquette={decoupe.pas === 'mois' ? 'Mois par mois' : 'Semaine par semaine'} icone="journal">
      {#snippet outils()}<Onglets nom="Mesure" choix={MESURES} actif={mesure} onchoisir={(id: string) => (mesure = id)} />{/snippet}
      <div class="graphe">
        <div class="axe" aria-hidden="true">{#each echelle.lignes as l (l)}<span style:top="{y(l)}%">{m.axe(l)}</span>{/each}</div>
        <div class="zone">
          {#each echelle.lignes as l (l)}<i class={['ligne', { zero: l === 0 }]} style:top="{y(l)}%"></i>{/each}
          <div class="barres">
            {#each barres as b, i (b.debut)}
              <button type="button" class={{ ouverte: ouverte?.debut === b.debut }} disabled={!b.parties.length} aria-pressed={ouverte?.debut === b.debut} aria-label="{nomTranche(b, true)} : {dire(b)}" onclick={() => (choisie = b.debut)}>
                {#if b.v === null}<span class="inconnu" style:top="{y(0)}%">?</span>
                {:else if b.v !== 0}<i class={['barre', { perte: b.v < 0 }]} style:top="{Math.min(y(b.v), y(0))}%" style:height="{Math.abs(y(b.v) - y(0))}%"></i>{/if}
                <span class={['bulle', { gauche: i > barres.length / 2 }]} aria-hidden="true"><b>{dire(b)}</b>{nomTranche(b, true)}{#if b.parties.length}<small>{detail(b.t).filter((x) => x !== dire(b)).join(', ')}</small>{/if}</span>
              </button>
            {/each}
          </div>
        </div>
        <div class="dates" aria-hidden="true">{#each barres as b, i (b.debut)}<span class={{ ouverte: ouverte?.debut === b.debut }}>{(barres.length - 1 - i) % saut === 0 ? nomTranche(b) : ''}</span>{/each}</div>
      </div>
      {#if mesure === 'pertes' && pertesPartielles}<span class="c-legende">{suiviesDepuis === null ? 'Aucune de ces parties n\'a suivi les pertes.' : `Morts et vaisseaux perdus sont suivis depuis le ${formatJour(suiviesDepuis)} : avant, le Copilote ne les voyait pas.`}</span>{/if}
      {#if ouverte}
        <div class="parties">
          <h3>{nomTranche(ouverte, true)}</h3>
          <table class="c-tableau">
            <thead><tr><th>Partie</th><th class="nombre">Durée</th><th class="nombre">Gains</th><th class="nombre">Missions</th><th class="nombre">Pertes</th><th>Vaisseaux</th></tr></thead>
            <tbody>
              {#each [...ouverte.parties].reverse() as p (p.debut)}
                <tr>
                  <td class="fixe"><button type="button" class="lien" title="Ouvrir le bilan de cette partie" onclick={() => onouvrir(p.session)}>{jour(p.debut)} à {heure(p.debut)}</button>{p.enCours ? ' en cours' : ''}</td>
                  <td class="nombre fixe">{formatDuree(p.dureeS)}</td>
                  <td class={['nombre', 'fixe', p.soldeConnu && ton(p.bilan.net)]}>{#if p.soldeConnu}{formatEcart(p.bilan.net)}{:else}<span class="c-absent" title="Pas de télémétrie pendant cette partie">inconnus</span>{/if}</td>
                  <td class="nombre">{p.bilan.missions.reussies || '–'}</td>
                  <td class="nombre">{p.morts.length + p.perdus.length || '–'}</td>
                  <td>{p.vols.map((v) => v.nom).join(', ') || '–'}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      {/if}
    </Tuile>
    <div class="bas">
      <Tuile etiquette="Tes vaisseaux" icone="vaisseau" nue>
        {#if flotte.length}
          <table class="c-tableau">
            <thead><tr><th>Vaisseau</th><th>Aux commandes</th><th class="nombre">Parties</th><th class="nombre">Sauts</th><th class="nombre">Perdus</th></tr></thead>
            <tbody>
              {#each flotte.slice(0, 12) as v (v.vaisseau)}
                <tr>
                  <td>{v.nom}</td>
                  <td class="part"><span>{#if v.s < 60 && !v.mesure}<span class="c-absent" title="Le journal du jeu n'en dit pas assez pour l'estimer">inconnu</span>{:else}{v.mesure ? '' : 'au moins '}{formatDuree(v.s)}{/if}</span><i class="c-barre" style:--p={flotte[0].s ? (v.s / flotte[0].s) * 100 : 0}><i></i></i></td>
                  <td class="nombre">{v.parties}</td><td class="nombre">{v.sauts || '–'}</td><td class="nombre">{v.perdus || '–'}</td>
                </tr>
              {/each}
            </tbody>
          </table>
          {#if flotte.some((v) => !v.mesure)}<p class="c-legende marge">« Au moins » : temps tiré des sauts du journal du jeu, le vol sans saut n'y paraît pas. Il est mesuré quand la télémétrie marche.</p>{/if}
        {:else}<p class="c-vide marge">Aucun vaisseau piloté sur cette période.</p>{/if}
      </Tuile>

      <Tuile etiquette="Ce qui t'a rapporté" icone="commerce" nue>
        {#if gains.length}
          <table class="c-tableau">
            <thead><tr><th>Activité</th><th class="nombre">Fois</th><th class="nombre">En moyenne</th><th class="nombre">Total</th></tr></thead>
            <tbody>
              {#each gains.slice(0, 12) as g (g.quoi + g.nom)}
                <tr><td>{g.nom}</td><td class="nombre">{g.fois || '–'}</td><td class={['nombre', 'fixe', ton(g.moyenne)]}>{g.fois ? formatEcart(g.moyenne) : '–'}</td><td class={['nombre', 'fixe', ton(g.total)]}>{formatEcart(g.total)}</td></tr>
              {/each}
            </tbody>
          </table>
        {:else}<p class="c-vide marge">Aucun gain noté sur cette période.</p>{/if}
        {#if ailleurs}<p class="c-legende marge">Entre deux parties suivies, ton solde a aussi bougé de {formatEcart(ailleurs)} aUEC, Copilote fermé ou télémétrie coupée.</p>{/if}
      </Tuile>
    </div>
    </div>

    <Tuile etiquette="Tes records" icone="rang">
      {#if exploits.length}
        <ul class="records">
          {#each exploits as r (r.id)}
            <li><button type="button" title="Ouvrir le bilan de cette partie" onclick={() => onouvrir(r.partie.session)}>
              <span>{RECORDS[r.id].nom}</span><b class="c-n3">{RECORDS[r.id].dire(r.valeur)}</b>
              <small>{[r.detail && lisible(r.detail), jour(r.partie.debut)].filter(Boolean).join(', ')}</small>
            </button></li>
          {/each}
        </ul>
      {:else}<span class="c-vide">Pas de partie sur cette période.</span>{/if}
    </Tuile>
  </div>
{/if}

<style>
  .haut { display: flex; align-items: center; gap: var(--e-4); margin-bottom: var(--e-3); }
  .dit { flex: 1; }
  .chiffres { display: grid; grid-template-columns: 1.5fr 1.2fr repeat(3, 1fr); gap: var(--e-3); }
  .chiffres .c-n1 { font-size: 3.25rem; }
  .suite { margin-left: var(--e-3); }
  .milieu { display: grid; grid-template-columns: minmax(0, 1fr) 290px; gap: var(--e-3); margin-top: var(--e-3); align-items: start; }
  .gauche { display: flex; flex-direction: column; gap: var(--e-3); min-width: 0; }
  .bas { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--e-3); align-items: start; }
  .marge { margin: 0; padding: 10px 22px 16px; }
  .bas :is(th, td) { padding: 9px 8px; }
  h3 { margin: 0 0 var(--e-1); font-size: var(--t-petit); }
  h3::first-letter { text-transform: uppercase; }

  .graphe { display: grid; grid-template: 220px 26px / 58px minmax(0, 1fr); margin-top: var(--e-2); }
  .axe { position: relative; font-size: var(--t-mini); color: var(--c-texte-doux); font-variant-numeric: tabular-nums; }
  .axe span { position: absolute; right: 10px; transform: translateY(-50%); white-space: nowrap; }
  .zone { position: relative; }
  .ligne { position: absolute; left: 0; right: 0; border-top: 1px solid var(--c-trait); }
  .ligne.zero { border-color: var(--c-trait-fort); }
  .barres, .dates { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); }
  .barres { position: absolute; inset: 0; }
  .barres button { position: relative; min-height: 0; padding: 0; border-radius: 0; background: none; box-shadow: none; transform: none; opacity: 1; }
  .barres button:hover, .barres button.ouverte { background: var(--c-voile); }
  .barres button:disabled { cursor: default; }
  .barre { position: absolute; left: 50%; width: min(64%, 34px); transform: translateX(-50%); min-height: 2px; border-radius: 4px 4px 0 0; background: var(--c-accent); opacity: 0.72; }
  .barre.perte { border-radius: 0 0 4px 4px; background: var(--c-danger); }
  .barres button:hover .barre, .ouverte .barre { opacity: 1; }
  .inconnu { position: absolute; left: 50%; transform: translate(-50%, -125%); color: var(--c-texte-doux); font-weight: 600; }
  .bulle { display: none; position: absolute; z-index: 5; top: 6px; left: calc(100% + 4px); padding: 8px 12px; border-radius: var(--r-moyen); background: var(--c-opaque); box-shadow: 0 0 0 1px var(--c-trait-fort), 0 12px 30px rgb(0 0 0 / 50%); text-align: left; white-space: nowrap; font-weight: 400; font-size: var(--t-mini); color: var(--c-texte); pointer-events: none; }
  .bulle.gauche { left: auto; right: calc(100% + 4px); }
  .bulle b { display: block; font-size: var(--t-petit); color: var(--c-texte-fort); }
  .bulle small { display: block; font-size: var(--t-mini); color: var(--c-texte-doux); }
  .barres button:hover .bulle, .barres button:focus-visible .bulle { display: block; }
  .dates { grid-column: 2; font-size: var(--t-mini); color: var(--c-texte-doux); }
  .dates span { padding-top: 6px; text-align: center; white-space: nowrap; }
  .dates .ouverte { color: var(--c-texte-fort); }
  .parties { margin-top: var(--e-2); }
  .parties :is(th, td) { padding: 7px 14px 7px 0; }
  .lien { margin-left: -6px; font-size: inherit; }

  .records { list-style: none; margin: 0 -10px; padding: 0; }
  .records button { display: flex; flex-direction: column; align-items: flex-start; gap: 3px; width: 100%; padding: 9px 10px; background: none; box-shadow: none; text-align: left; font-weight: 400; }
  .records button:hover { background: var(--c-voile); }
  .records span, .records small { font-size: var(--t-mini); color: var(--c-texte-doux); }
  .part { min-width: 170px; }
  .part span { display: block; margin-bottom: 5px; font-variant-numeric: tabular-nums; }
  .part > .c-barre { display: block; }
  @container (max-width: 1050px) { .chiffres { grid-template-columns: repeat(2, 1fr); } .milieu, .bas { grid-template-columns: 1fr; } }
</style>
