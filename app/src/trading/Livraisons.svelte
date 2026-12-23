<script lang="ts">
  // « Livraisons » : je pars d'ici, je vais là ; quels contrats de transport peuvent se faire sur ce trajet,
  // à l'aller et au retour ? Avec un seul bout choisi, les contrats sont regroupés par ce qu'ils ont à l'autre bout.
  // Ce sont les lieux possibles d'après les fichiers du jeu : le serveur tire le trajet réel à chaque offre,
  // et le jeu ne dit pas à l'app quels contrats sont proposés en ce moment. Les contrats déjà acceptés, eux, sont reconnus.
  import { onMount } from 'svelte';
  import { Icone, ListeDeroulante, Tuile } from '@copilote/ui';
  import {
    astreDuFichier, filtrer, frequentation, nomLieuLivraison, nomMarchandise, replier, surRoute, tournees, zonesLivraison, RANGS_TRANSPORT,
    type ContratLivraison, type ContratSurRoute, type LieuLivraison, type Tournee,
  } from '@copilote/encyclopedie';
  import { chargerLivraisons, lesLivraisons, reglagesLivraisons as r } from '../lib/encyclopedie.svelte';
  import { chargerLieux, nomAstre } from '../lib/lieux.svelte';
  import { etat } from '../lib/etat.svelte';
  import ChoixZone, { type ChoixDeZone } from './ChoixZone.svelte';

  let message = $state('');
  onMount(() => {
    chargerLivraisons().catch((e) => (message = `Données illisibles : ${e}`));
    chargerLieux().catch(() => {});
  });
  const p = $derived(lesLivraisons());

  const PLANETES: Record<string, string> = { HUR: 'Hurston', CRU: 'Crusader', ARC: 'ArcCorp', MIC: 'microTech' };
  function astre(code: string | null): string {
    if (!code) return '';
    const region = code.match(/^Region([A-D])$/), lagrange = code.match(/^([A-Z]{3})_(L\d)$/);
    if (lagrange) return `${PLANETES[lagrange[1]] ?? lagrange[1]}, point ${lagrange[2]}`;
    // Carte pas encore lue, ou astre qu'elle ne connaît pas : le système plutôt qu'un code du jeu.
    return nomAstre(code) ?? (region ? `Pyro, région ${region[1]}` : /^Stanton\d/.test(code) ? 'Stanton' : code.replace(/_/g, '-'));
  }
  // Trois avant-postes de Pyro s'appellent « Windfall » : l'astre écrit dans le nom du fichier les départage.
  const homonymes = $derived.by(() => {
    const n = new Map<string, number>();
    for (const l of p?.lieux ?? []) n.set(nomLieuLivraison(l), (n.get(nomLieuLivraison(l)) ?? 0) + 1);
    return new Set([...n].filter(([, k]) => k > 1).map(([nom]) => nom));
  });
  const precision = (l: LieuLivraison) => (homonymes.has(nomLieuLivraison(l)) ? nomAstre(astreDuFichier(l) ?? '') : undefined);
  const ou = (l: LieuLivraison) => [precision(l), astre(l.astre)].filter(Boolean).join(' · ');
  const nomLieu = (i: number) => {
    const l = p!.lieux[i], precis = precision(l);
    return nomLieuLivraison(l) + (precis ? ` (${precis})` : '');
  };

  const choixRangs = [{ id: '', nom: 'Tous les rangs' }, ...RANGS_TRANSPORT.map((x) => ({ id: x, nom: `Jusqu'au rang ${x}` }))];
  const choixCaisses = [{ id: '', nom: 'Toutes les caisses' }, ...[1, 2, 4, 8, 16, 24, 32].map((n) => ({ id: String(n), nom: `Caisses de ${n} SCU au plus` }))];
  const contrats = $derived(p ? filtrer(p, { rang_max: r.rang || null, caisse_max: Number(r.caisse) || null }) : []);
  const passages = $derived(p ? frequentation(p, contrats) : []);
  const zones = $derived(p ? zonesLivraison(p) : []);

  /** Les lieux d'un choix (« lieu:12 », « alentours:Stanton1 »…). */
  function lieuxDe(id: string | null): number[] {
    if (!id || !p) return [];
    if (id.startsWith('lieu:')) return [Number(id.slice(5))];
    return zones.find((z) => z.id === id)?.lieux ?? [];
  }
  function choixPour(sens: 'departs' | 'arrivees'): ChoixDeZone[] {
    if (!p) return [];
    const compte = (lieux: number[]) => contrats.filter((c) => c[sens].some((g) => g.some((i) => lieux.includes(i)))).length;
    const larges = zones.map((z) => ({
      id: z.id, zone: true, nombre: compte(z.lieux),
      nom: z.genre === 'alentours' ? `${astre(z.code)} et ses alentours` : z.genre === 'systeme' ? 'Pyro, tout le système' : `${astre(z.code)}, tout l'astre`,
      detail: `${z.lieux.length} lieux de fret${z.genre === 'alentours' ? ' : la planète, ses lunes, ses stations' : ''}`,
    }));
    const lieux = p.lieux.map((l, i) => ({ id: `lieu:${i}`, nom: nomLieu(i), detail: astre(l.astre), nombre: passages[i]?.[sens] ?? 0 }));
    return [...larges, ...lieux.sort((a, b) => b.nombre - a.nombre || a.nom.localeCompare(b.nom, 'fr'))].filter((c) => c.nombre > 0);
  }
  const choixDepart = $derived(choixPour('departs'));
  const choixArrivee = $derived(choixPour('arrivees'));
  const nomChoix = (id: string | null) => [...choixDepart, ...choixArrivee].find((c) => c.id === id)?.nom ?? '';

  // Là où tu es, d'après le jeu : le lieu de fret du même nom, sinon les alentours de l'astre.
  const normal = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const ici = $derived.by(() => {
    const chemin = etat.lieu?.chemin ?? [];
    if (!p || !chemin.length) return null;
    for (const nom of [...chemin].reverse()) {
      const i = p.lieux.findIndex((l) => normal(nomLieuLivraison(l)) === normal(nom) || normal(l.nom) === normal(nom));
      if (i >= 0 && (passages[i]?.departs ?? 0) > 0) return `lieu:${i}`;
      const z = zones.find((x) => x.genre === 'alentours' && normal(astre(x.code)) === normal(nom));
      if (z) return z.id;
    }
    return null;
  });

  const A = $derived(lieuxDe(r.depart)), B = $derived(lieuxDe(r.arrivee));
  const aller = $derived(p && A.length && B.length ? surRoute(p, A, B, contrats) : []);
  const retour = $derived(p && A.length && B.length && r.depart !== r.arrivee ? surRoute(p, B, A, contrats) : []);
  // Un seul bout choisi, et c'est un lieu : les groupes par autre bout. Une zone : ses lieux, à choisir.
  const seul = $derived(A.length && !B.length ? { sens: 'depart' as const, id: r.depart!, lieux: A } : B.length && !A.length ? { sens: 'arrivee' as const, id: r.arrivee!, lieux: B } : null);
  const groupes = $derived(p && seul?.lieux.length === 1 ? tournees(p, seul.lieux[0], seul.sens, contrats) : []);

  /** Contrats acceptés en ce moment, reconnus dans le paquet par leur identifiant. */
  const acceptes = $derived(new Set(etat.contrats.map((c) => c.contratId).filter((x): x is string => !!x)));
  const enCours = $derived(p ? p.contrats.filter((c) => acceptes.has(c.id)) : []);
  const lieuxPossibles = (g: number[][]) => g.map((x) => (x.length === 1 ? nomLieu(x[0]) : `un lieu parmi ${x.length}`)).join(', puis ');

  interface Ligne { x: ContratSurRoute; ids: string[]; marchandises: string[] }
  /** Replie les contrats qui se présentent pareil sur ce trajet (seule la marchandise ou le tirage change). */
  function lignes(route: ContratSurRoute[]): Ligne[] {
    const l = new Map<string, Ligne>();
    for (const x of route) {
      const c = x.contrat;
      const cle = [c.titre, c.donneur, c.rang, c.scu_max_caisse, c.scu_total, x.depart_sur, x.arrivee_sur, x.departs_possibles, x.arrivees_possibles, x.arrets_ailleurs].join('|');
      const ligne = l.get(cle) ?? { x, ids: [], marchandises: [] };
      ligne.ids.push(c.id);
      for (const m of c.marchandises ?? []) if (!ligne.marchandises.includes(m)) ligne.marchandises.push(m);
      l.set(cle, ligne);
    }
    return [...l.values()];
  }
  const fret = (m: string[]) => (m.length ? m.slice(0, 3).map(nomMarchandise).join(', ') + (m.length > 3 ? ` et ${m.length - 3} autre${m.length > 4 ? 's' : ''}` : '') : '—');
  const tirage = (sur: boolean, iciN: number, possibles: number) => (sur ? (possibles > 1 ? 'Toujours dans la zone' : 'Toujours ici') : `${iciN > 1 ? `${iciN} lieux` : '1 lieu'} sur ${possibles} possibles`);
  function bout(g: Tournee): string {
    if (g.autre_sur) return nomLieu(g.autres[0]);
    const [min, max] = g.arrets_autres;
    return `${max === 1 ? 'un lieu' : `${min === max ? '' : `${min} à `}${max} arrêts`} parmi ${g.autres.length}${max === 1 ? '' : ' lieux'}`;
  }
  const fixes = (route: ContratSurRoute[]) => route.filter((x) => x.depart_sur && x.arrivee_sur).length;
  function inverser() { [r.depart, r.arrivee] = [r.arrivee, r.depart]; }
  /** Élargit un bout choisi aux alentours de sa planète. */
  function alentoursDe(id: string | null): string | null {
    const [i] = lieuxDe(id);
    return id?.startsWith('lieu:') ? zones.find((z) => z.genre === 'alentours' && z.lieux.includes(i))?.id ?? null : null;
  }
  const plusLarge = $derived({ depart: alentoursDe(r.depart), arrivee: alentoursDe(r.arrivee) });
  const contratAccepte = (ids: string[]) => ids.some((i) => acceptes.has(i));
</script>

{#snippet table(route: ContratSurRoute[])}
  <table class="c-tableau">
    <colgroup><col /><col style="width: 15%" /><col style="width: 17%" /><col style="width: 92px" /><col style="width: 92px" /><col style="width: 17%" /><col style="width: 17%" /></colgroup>
    <thead><tr><th>Contrat</th><th>Donneur</th><th>Fret</th><th class="nombre">Volume</th><th class="nombre">Caisse</th><th>Retrait</th><th>Livraison</th></tr></thead>
    <tbody>
      {#each lignes(route) as l (l.ids[0])}
        {const c = $derived(l.x.contrat)}
        <tr class={{ accepte: contratAccepte(l.ids) }}>
          <td>
            <b>{c.titre}</b>{#if l.ids.length > 1}<span class="doux fois">× {l.ids.length}</span>{/if}
            {#if contratAccepte(l.ids)}<span class="c-mot c-ton-ok marque">accepté</span>{/if}
            {#if l.x.arrets_ailleurs}<small>+ {l.x.arrets_ailleurs} arrêt{l.x.arrets_ailleurs > 1 ? 's' : ''} ailleurs</small>{/if}
          </td>
          <td class="doux">{c.donneur ?? '—'}</td>
          <td class="doux">{fret(l.marchandises)}</td>
          <td class="nombre">{c.scu_total ? `${c.scu_total} SCU` : '—'}</td>
          <td class="nombre">{c.scu_max_caisse ? `${c.scu_max_caisse} SCU` : '—'}</td>
          <td class={l.x.depart_sur ? 'sur' : 'tire'}>{tirage(l.x.depart_sur, l.x.departs_ici.length, l.x.departs_possibles)}</td>
          <td class={l.x.arrivee_sur ? 'sur' : 'tire'}>{tirage(l.x.arrivee_sur, l.x.arrivees_ici.length, l.x.arrivees_possibles)}</td>
        </tr>
      {/each}
    </tbody>
  </table>
{/snippet}

{#if p}
  <div class="vue">
    <section class="c-plaque trajet" aria-label="Trajet">
      <div class="bout">
        <ChoixZone bind:value={r.depart} choix={choixDepart} etiquette="Je pars de" invite="Une station, un avant-poste, une planète…" />
        {#if ici && ici !== r.depart}<button type="button" class="petit" onclick={() => (r.depart = ici)}><Icone nom="lieu" taille={14} /> Là où je suis</button>{/if}
      </div>
      <button type="button" class="inverser" onclick={inverser} disabled={!r.depart && !r.arrivee} aria-label="Inverser le départ et l'arrivée" title="Inverser le départ et l'arrivée">⇄</button>
      <div class="bout">
        <ChoixZone bind:value={r.arrivee} choix={choixArrivee} etiquette="Je vais à" invite="Ma destination…" />
      </div>
      <div class="filtres">
        <ListeDeroulante bind:value={r.rang} choix={choixRangs} nom="Rang de transporteur" />
        <ListeDeroulante bind:value={r.caisse} choix={choixCaisses} nom="Plus grande caisse acceptée" />
      </div>
    </section>

    <div class="resultats">
      {#if enCours.length}
        <Tuile etiquette="Tes contrats de fret en cours" icone="contrat" note={`${enCours.length} accepté${enCours.length > 1 ? 's' : ''}`}>
          <ul class="encours">
            {#each enCours as c (c.id)}
              <li><b>{c.titre}</b><span class="doux">Retrait : {lieuxPossibles(c.departs)} · Livraison : {lieuxPossibles(c.arrivees)}</span></li>
            {/each}
          </ul>
        </Tuile>
      {/if}

      {#if A.length && B.length}
        <header>
          <h2>{nomChoix(r.depart)} <span class="fleche">→</span> {nomChoix(r.arrivee)}</h2>
          <p class="c-legende">
            {#if aller.length}{aller.length} contrat{aller.length > 1 ? 's peuvent' : ' peut'} se faire à l'aller, dont {fixes(aller)} au trajet fixé{:else}Aucun contrat à l'aller{/if}{#if retour.length} · {retour.length} au retour{/if}.
            Cherche-les au terminal des contrats : ils ne sont pas tous proposés en même temps.
          </p>
        </header>
        {#if aller.length}
          <Tuile etiquette="À l'aller" icone="lieu" note={`${aller.length} contrat${aller.length > 1 ? 's' : ''}`}>{@render table(aller)}</Tuile>
        {:else}
          <div class="c-plaque vide">
            <p>Aucun contrat de transport ne peut retirer du fret à <b>{nomChoix(r.depart)}</b> et le livrer à <b>{nomChoix(r.arrivee)}</b> avec ces réglages.</p>
            <div class="pistes">
              {#if plusLarge.depart}<button type="button" onclick={() => (r.depart = plusLarge.depart)}>Partir de {nomChoix(plusLarge.depart)}</button>{/if}
              {#if plusLarge.arrivee}<button type="button" onclick={() => (r.arrivee = plusLarge.arrivee)}>Aller vers {nomChoix(plusLarge.arrivee)}</button>{/if}
              {#if r.rang || r.caisse}<button type="button" onclick={() => { r.rang = ''; r.caisse = ''; }}>Retirer les filtres</button>{/if}
            </div>
          </div>
        {/if}
        {#if retour.length}
          <Tuile etiquette={`Au retour : ${nomChoix(r.arrivee)} → ${nomChoix(r.depart)}`} icone="lieu" note={`${retour.length} contrat${retour.length > 1 ? 's' : ''}`}>{@render table(retour)}</Tuile>
        {/if}
      {:else if seul && seul.lieux.length === 1}
        {const total = $derived(groupes.reduce((s, g) => s + g.contrats.length, 0))}
        <header>
          <h2>{nomLieu(seul.lieux[0])}</h2>
          <p class="c-legende">
            {ou(p.lieux[seul.lieux[0]])} · {total} contrat{total > 1 ? 's' : ''} {seul.sens === 'depart' ? 'peuvent y retirer du fret' : 'peuvent y livrer'}, en {groupes.length} groupe{groupes.length > 1 ? 's' : ''}.
            Choisis {seul.sens === 'depart' ? 'une destination' : 'un départ'} pour ne garder que ton trajet.
          </p>
        </header>
        {#each groupes as g (g.autres.join(',') + g.sur)}
          {const replies = $derived(replier(g.contrats))}
          <Tuile etiquette={`${seul.sens === 'depart' ? 'Livraison' : 'Retrait'} : ${bout(g)}`} icone="lieu" note={`${g.contrats.length} contrat${g.contrats.length > 1 ? 's' : ''}`}>
            <div class="mots">
              <span class={['c-mot', g.sur ? 'c-ton-ok' : 'c-ton-attention']}>{g.sur ? (seul.sens === 'depart' ? 'Retrait toujours ici' : 'Livraison toujours ici') : 'Ici ou ailleurs, selon l\'offre'}</span>
              {#if g.autre_sur}
                <button type="button" class="petit" onclick={() => (seul.sens === 'depart' ? (r.arrivee = `lieu:${g.autres[0]}`) : (r.depart = `lieu:${g.autres[0]}`))}>Voir ce trajet</button>
              {/if}
            </div>
            {#if !g.autre_sur}
              <p class="autres">{#each g.autres as i, n (i)}{n ? ', ' : ''}<button type="button" class="lien" onclick={() => (seul.sens === 'depart' ? (r.arrivee = `lieu:${i}`) : (r.depart = `lieu:${i}`))}>{nomLieu(i)}</button>{/each}</p>
            {/if}
            <table class="c-tableau">
              <colgroup><col style="width: 34%" /><col style="width: 20%" /><col /><col style="width: 96px" /><col style="width: 96px" /><col style="width: 80px" /></colgroup>
              <thead><tr><th>Contrat</th><th>Donneur</th><th>Fret</th><th class="nombre">Volume</th><th class="nombre">Caisse</th><th class="nombre">Arrêts</th></tr></thead>
              <tbody>
                {#each replies as l (l.ids[0])}
                  <tr class={{ accepte: contratAccepte(l.ids) }}>
                    <td><b>{l.titre}</b>{#if l.ids.length > 1}<span class="doux fois">× {l.ids.length}</span>{/if}{#if contratAccepte(l.ids)}<span class="c-mot c-ton-ok marque">accepté</span>{/if}</td>
                    <td class="doux">{l.donneur ?? '—'}</td>
                    <td class="doux">{fret(l.marchandises)}</td>
                    <td class="nombre">{l.scu_total ? `${l.scu_total} SCU` : '—'}</td>
                    <td class="nombre">{l.scu_max_caisse ? `${l.scu_max_caisse} SCU` : '—'}</td>
                    <td class="nombre">{l.arrets}</td>
                  </tr>
                {/each}
              </tbody>
            </table>
          </Tuile>
        {/each}
      {:else if seul}
        <header>
          <h2>{nomChoix(seul.id)}</h2>
          <p class="c-legende">Choisis {seul.sens === 'depart' ? 'une destination' : 'un départ'} pour voir les contrats du trajet, ou un lieu précis de la zone :</p>
        </header>
        <div class="grille">
          {#each seul.lieux.filter((i) => (passages[i]?.[seul.sens === 'depart' ? 'departs' : 'arrivees'] ?? 0) > 0) as i (i)}
            <button type="button" class="carte" onclick={() => (seul.sens === 'depart' ? (r.depart = `lieu:${i}`) : (r.arrivee = `lieu:${i}`))}>
              <b>{nomLieu(i)}</b><small>{astre(p.lieux[i].astre)}</small><span class="c-n3">{passages[i][seul.sens === 'depart' ? 'departs' : 'arrivees']}</span>
            </button>
          {/each}
        </div>
      {:else}
        <div class="c-plaque vide accueil">
          <h2>Rentabilise ton trajet</h2>
          <p>Dis d'où tu pars et où tu vas : l'app liste les contrats de transport qui peuvent se faire sur ce trajet, à l'aller et au retour. Tu sais alors lesquels chercher au terminal des contrats avant de partir.</p>
          <p class="c-legende">Lieux de fret les plus fournis :</p>
          <div class="pistes">
            {#each choixDepart.filter((c) => !c.zone).slice(0, 10) as c (c.id)}<button type="button" onclick={() => (r.depart = c.id)}>{c.nom} <span class="doux">{c.nombre}</span></button>{/each}
          </div>
        </div>
      {/if}

      <p class="c-legende note">
        Lieux possibles d'après les fichiers du jeu {p.version_jeu}. Le serveur tire le vrai trajet quand il propose un contrat et fixe la paie : ni l'un ni l'autre n'est dans les fichiers, et le jeu ne dit pas à l'app quels contrats sont proposés en ce moment.
        « Toujours ici » : le contrat passe par là à chaque fois. « 1 lieu sur 4 possibles » : il peut aussi tomber ailleurs. « × 3 » : trois contrats qui se présentent pareil, avec une autre marchandise ou un autre tirage.
      </p>
    </div>
  </div>
{:else if message}<p class="c-vide" role="alert">{message}</p>
{:else}<p class="c-vide">Lecture des contrats de transport…</p>{/if}

<style>
  .vue { flex: 1; min-height: 0; display: flex; flex-direction: column; gap: var(--e-4); }
  .trajet { flex: none; display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr) minmax(220px, 280px); gap: var(--e-4); align-items: start; padding: 18px 20px; overflow: visible; }
  .bout { display: flex; flex-direction: column; gap: var(--e-2); align-items: stretch; min-width: 0; }
  .bout > button { align-self: flex-start; display: inline-flex; align-items: center; gap: 6px; }
  .inverser { margin-top: 27px; width: 44px; height: 44px; padding: 0; font-size: 1.25rem; border-radius: 50%; }
  .filtres { display: flex; flex-direction: column; gap: var(--e-2); margin-top: 21px; }
  .petit { min-height: 28px; padding: 0 10px; font-size: var(--t-mini); }

  .resultats { flex: 1; min-height: 0; overflow: auto; display: flex; flex-direction: column; gap: var(--e-4); padding-right: 4px; }
  .resultats > :global(*) { flex: none; }
  h2 { margin: 0 0 4px; font-size: var(--t-fort); }
  .fleche { color: var(--c-accent); margin: 0 6px; }
  p { margin: 0; }
  .c-tableau { table-layout: fixed; }
  th { white-space: nowrap; }
  td b { font-weight: 550; color: var(--c-texte-fort); }
  td small { display: block; font-size: var(--t-mini); color: var(--c-texte-doux); }
  .fois { margin-left: 8px; white-space: nowrap; }
  .marque { margin-left: 10px; }
  .doux { color: var(--c-texte-doux); }
  td.sur { color: var(--c-ok-texte); }
  td.tire { color: var(--c-attention-texte); }
  tr.accepte > td { background: var(--c-ok-fond); }
  .mots { display: flex; flex-wrap: wrap; align-items: center; gap: var(--e-3); margin-bottom: var(--e-2); }
  .autres { font-size: var(--t-petit); margin-bottom: var(--e-2); line-height: 1.6; }
  .lien { display: inline; padding: 0; min-height: 0; height: auto; background: none; box-shadow: none; color: var(--c-accent); font-weight: 500; font-size: inherit; }
  .lien:hover { text-decoration: underline; background: none; box-shadow: none; }
  .vide { padding: 28px 32px; display: flex; flex-direction: column; gap: var(--e-3); }
  .accueil { max-width: 860px; }
  .accueil p { line-height: 1.5; }
  .pistes { display: flex; flex-wrap: wrap; gap: var(--e-2); }
  .encours { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: var(--e-2); }
  .encours li { display: flex; flex-direction: column; gap: 2px; }
  .encours b { font-weight: 550; color: var(--c-texte-fort); }
  .encours span { font-size: var(--t-petit); }
  .grille { display: grid; grid-template-columns: repeat(auto-fill, minmax(250px, 1fr)); gap: var(--e-3); }
  .carte { display: grid; grid-template-columns: 1fr auto; gap: 2px var(--e-3); align-items: center; padding: 14px 16px; text-align: left; height: auto; }
  .carte b { font-weight: 550; }
  .carte small { grid-column: 1; font-size: var(--t-mini); color: var(--c-texte-doux); font-weight: 400; }
  .carte .c-n3 { grid-column: 2; grid-row: 1 / span 2; }
  .note { line-height: 1.5; max-width: 1100px; }
</style>
