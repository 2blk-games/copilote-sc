<script lang="ts">
  // La fiche d'une mission : toutes les étapes d'avance, ce qu'elle demande avec où le trouver, un arrêt
  // qui regroupe les achats, et où livrer. En cours, elle suit le jeu ; sinon elle sert à se préparer.
  import { Icone, Tuile } from '@copilote/ui';
  import type { ContratEnCours } from '@copilote/domaine';
  import { direDemande, etapeEnCours, etapesDe, genreMission, lignesDemandes, nomDe, quantiteDemande, titreMission, type Deroule, type Nom } from '@copilote/missions';
  import { demanderFiche } from '../lib/demande.svelte';
  import { lIndex, prix } from '../lib/encyclopedie.svelte';
  import { sourcesDe, tourneeAchats } from '../lib/fiche-mission';
  import { distanceDepuis, idLieu, lieuxPrets } from '../lib/lieux.svelte';
  import { cocherDemande, coches, cochesDe, lieuxLivraison, textesDuJeu } from '../lib/missions.svelte';
  import { aller } from '../lib/navigation.svelte';
  import { donnees } from '../lib/plans.svelte';
  import { km } from '../carte/libelles';
  import Ou from './Ou.svelte';

  let { deroule: d, contrat = null, contratId, chemin }: { deroule: Deroule | null; contrat?: ContratEnCours | null; contratId: string | null; chemin: string[] } = $props();

  const cle = $derived(contrat?.missionId ?? contratId ?? '');
  const lignes = $derived(d ? lignesDemandes(d, contrat ?? undefined, contrat ? cochesDe(contrat) : (coches.par[cle] ?? {})) : []);
  const etapes = $derived(d ? etapesDe(d) : []);
  const encours = $derived(d && contrat ? etapeEnCours(d, lignes) : null);
  const reunis = $derived(lignes.filter((l) => l.etat !== 'a_trouver').length);
  const cherche = $derived(!d?.a_charger);

  // Les noms et la consigne tels que le jeu de ce PC les écrit (traduction installée).
  let textes = $state.raw<Record<string, string>>({});
  $effect(() => {
    const cles = [d?.cle_titre, d?.cle_texte, ...(d?.demandes ?? []).map((x) => x.cle_nom)].filter((x): x is string => !!x);
    let vivant = true;
    textes = {};
    textesDuJeu(cles).then((t) => { if (vivant) textes = t; });
    return () => { vivant = false; };
  });
  /** Les parties que le serveur remplit (« ~mission(…) ») et la mise en forme du jeu ne sont pas du texte. */
  const consigne = $derived((textes[d?.cle_texte ?? ''] ?? '').replace(/~mission\([^)]*\)/g, '…').replace(/<[^>]+>/g, '').replace(/\\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim());
  const titre = $derived(contrat?.titre ?? textes[d?.cle_titre ?? '']?.replace(/~mission\([^)]*\)/g, '…') ?? (d ? titreMission(d) : null) ?? 'Mission sans titre');

  const km0 = (nom: string) => (lieuxPrets() ? distanceDepuis(chemin, nom) : null);
  const arrets = $derived.by(() => {
    void prix.revision;
    const index = lIndex();
    if (!index || !cherche) return [];
    return tourneeAchats(lignes.filter((l) => l.etat === 'a_trouver').map((l) => ({ rang: l.rang, boutiques: sourcesDe(index, l.demande).boutiques })), km0);
  });
  const nomRang = (rang: number) => { const x = d!.demandes![rang]; return textes[x.cle_nom ?? ''] ?? nomDe(x as Nom); };

  const livraison = $derived(lieuxLivraison(d, contrat));
  const lieux = $derived(livraison.noms.map((nom) => ({ nom, km: km0(nom), id: idLieu(nom) })).sort((a, b) => (a.km ?? Infinity) - (b.km ?? Infinity)));
  function surLaCarte(id: string) { demanderFiche('carte', id); aller('carte'); }

  const gains = $derived.by(() => {
    const r = contratId ? donnees()?.cat.recompenses(contratId) : null;
    if (r?.etat !== 'connu') return null;
    const c = r.contrat, plans = donnees()!.cat.plansDe(c);
    return {
      objets: (c.objets ?? []).map((o) => `${nomDe(o)}${(o.quantite ?? 1) > 1 ? ` × ${o.quantite}` : ''}`),
      plans: plans.slice(0, 4).map((p) => nomDe(p.plan)), autres: Math.max(0, plans.length - 4), reputation: (c.reputation ?? []).map((x) => x[2]).filter((n) => n > 0),
    };
  });
  const MOTS = { a_trouver: null, reuni: { mot: 'Réuni', ton: 'c-ton-accent' }, livre: { mot: 'Livré', ton: 'c-ton-ok' } } as const;
  const ICONE = { reunir: 'chasse', charger: 'charge', faire: 'contrat', livrer: 'lieu' } as const;
</script>

<article class="fiche" aria-label={titre}>
  <header>
    <div>
      <h2>{titre}</h2>
      <p class="c-legende">{[d ? genreMission(d) : null, contrat?.donneur, d?.partageable ? 'se partage en groupe' : null].filter(Boolean).join(' · ') || 'Contrat en cours'}</p>
    </div>
    <span class={['c-etiq', { actif: contrat }]}>{contrat ? 'En cours' : 'À préparer'}</span>
  </header>

  <div class="tuiles">
    <div class="colonne">
      {#if etapes.length}
        <Tuile etiquette="Les étapes" icone="chasse" note={etapes.length > 1 ? `${etapes.length} étapes` : null}>
          <ol class="etapes">
            {#each etapes as e, i (i)}
              <li class={{ encours: i === encours, passee: encours !== null && i < encours }} aria-current={i === encours ? 'step' : undefined}>
                <span class="numero">{#if encours !== null && i < encours}<Icone nom="fait" />{:else}{i + 1}{/if}</span>
                <span class="texte">{e.texte}{#if i === encours}<small>C'est là que tu en es</small>{/if}</span>
                <Icone nom={ICONE[e.genre]} />
              </li>
            {/each}
          </ol>
        </Tuile>
      {/if}

      {#if lignes.length}
        <Tuile etiquette={cherche ? 'Ce que tu dois réunir' : 'La marchandise'} icone="echange" note={cherche ? `${reunis} sur ${lignes.length}` : null}>
          {#if cherche}<div class="c-barre ok" style:--p={(reunis / lignes.length) * 100}><i></i></div>{:else}<p class="c-legende">Elle t'attend au point de départ, tu n'as rien à acheter.</p>{/if}
          <ul class="demandes">
            {#each lignes as l (l.rang)}
              {const x = $derived(l.demande)}
              <li class={l.etat}>
                {#if x.au_choix}
                  <div class="tete">
                    {#if cherche}<input type="checkbox" checked={l.etat !== 'a_trouver'} disabled={l.etat === 'livre'} aria-label="Réuni : {direDemande(x)}" onchange={(e) => cocherDemande(cle, l.rang, e.currentTarget.checked)} />{/if}
                    <b>L'un de ces lots, au choix</b>
                    {#if MOTS[l.etat]}<span class="c-mot {MOTS[l.etat]!.ton}">{MOTS[l.etat]!.mot}</span>{/if}
                  </div>
                  {#each x.au_choix as lot, k (k)}
                    <details>
                      <summary>{lot.map(direDemande).join(' + ')}</summary>
                      {#each lot as y, n (n)}<Ou demande={y} {chemin} />{/each}
                    </details>
                  {/each}
                {:else}
                  <label class="tete">
                    {#if cherche}<input type="checkbox" checked={l.etat !== 'a_trouver'} disabled={l.etat === 'livre'} onchange={(e) => cocherDemande(cle, l.rang, e.currentTarget.checked)} />{/if}
                    <span class="nom"><b>{nomRang(l.rang)}</b>
                      {#if l.achetes}<small>{l.achetes} acheté{l.achetes > 1 ? 's' : ''} depuis que tu as la mission</small>
                      {:else if x.nom_fr && textes[x.cle_nom ?? ''] === undefined}<small>{x.nom}</small>{/if}
                    </span>
                    {#if MOTS[l.etat]}<span class="c-mot {MOTS[l.etat]!.ton}">{MOTS[l.etat]!.mot}</span>{/if}
                    <span class="combien">{x.scu !== undefined ? quantiteDemande(x) : `× ${quantiteDemande(x)}`}</span>
                  </label>
                  {#if cherche && l.etat === 'a_trouver'}<div class="retrait"><Ou demande={x} {chemin} /></div>{/if}
                {/if}
              </li>
            {/each}
          </ul>
        </Tuile>
      {/if}

      {#if contrat?.objectifs.length}
        <Tuile etiquette="Annoncé par le jeu" icone="journal">
          <ul class="objectifs">
            {#each contrat.objectifs as o, i (o.id ?? i)}<li class={{ fait: o.fait }}><Icone nom={o.fait ? 'fait' : 'rond'} /><span>{o.texte}</span></li>{/each}
          </ul>
        </Tuile>
      {/if}
      {#if !d}
        <p class="c-vide">{contrat?.contratId ? "Les fichiers du jeu ne décrivent pas les étapes de cette mission." : "Le jeu n'a pas encore dit de quel contrat il s'agit : la fiche se remplit dès son premier repère."}</p>
      {/if}
    </div>

    <div class="colonne">
      {#if arrets.length}
        <Tuile etiquette={arrets.length === 1 ? 'Tout au même endroit' : `Tes courses en ${arrets.length} arrêts`} icone="solde" ton="voix">
          {#each arrets as a (a.lieu)}
            {const id = $derived(idLieu(a.nom))}
            <div class="arret">
              <div class="tete">
                <b>{a.nom}</b>
                {#if a.km === 0}<span class="c-mot c-ton-ok">Tu y es</span>{:else if a.km}<span class="combien">{km(a.km)}</span>{/if}
              </div>
              <p class="c-legende">{a.lieu}</p>
              <ul class="achats">{#each a.achats as x (x.rang)}<li><span>{nomRang(x.rang)}<small>{x.boutique}</small></span><span class="combien">{x.prix.toLocaleString('fr-FR')} aUEC</span></li>{/each}</ul>
              {#if id}<button type="button" class="petit" onclick={() => surLaCarte(id)}><Icone nom="carte" />Voir sur la carte</button>{/if}
            </div>
          {/each}
          <p class="c-legende">Prix à l'unité relevés par les joueurs sur UEX : ils peuvent avoir changé.</p>
        </Tuile>
      {/if}

      {#if etapes.some((e) => e.genre === 'livrer')}
        <Tuile etiquette="Où livrer" icone="lieu" note={lieux.length > 1 ? (livraison.tire ? 'un seul sera retenu' : 'au choix') : null}>
          {#if lieux.length}
            <ul class="lieux">
              {#each lieux as l (l.nom)}
                <li>
                  <span><b>{l.nom}</b>{#if l.km === 0}<small>Tu y es</small>{:else if l.km}<small>{km(l.km)}</small>{/if}</span>
                  {#if l.id}<button type="button" class="petit" aria-label="Voir {l.nom} sur la carte" onclick={() => surLaCarte(l.id!)}><Icone nom="carte" />Carte</button>{/if}
                </li>
              {/each}
            </ul>
            {#if livraison.tire}<p class="c-legende">Le jeu en choisit un quand tu acceptes la mission.</p>{/if}
          {:else}<p class="c-vide">Le serveur choisit le lieu quand tu acceptes la mission. Il est écrit dans le mobiGlas.</p>{/if}
        </Tuile>
      {/if}

      {#if gains && (gains.objets.length || gains.plans.length || gains.reputation.length)}
        <Tuile etiquette="Ce que tu y gagnes" icone="rang">
          <ul class="gains">
            {#each gains.objets as o, i (i)}<li>{o}</li>{/each}
            {#if gains.plans.length}<li>Un plan possible parmi : {gains.plans.join(', ')}{gains.autres ? ` et ${gains.autres} autres` : ''}</li>{/if}
            {#if gains.reputation.length}<li>+{Math.max(...gains.reputation)} de réputation</li>{/if}
          </ul>
        </Tuile>
      {/if}

      {#if consigne || d?.echec_crime || d?.echec_prison}
        <Tuile etiquette="À savoir" icone="alerte">
          {#if d?.echec_crime || d?.echec_prison}<p class="risque">La mission échoue si tu {[d.echec_crime ? 'deviens recherché' : null, d.echec_prison ? 'pars en prison' : null].filter(Boolean).join(' ou si tu ')}.</p>{/if}
          {#if consigne}<details><summary>La consigne du jeu</summary><p class="consigne">{consigne}</p></details>{/if}
        </Tuile>
      {/if}
    </div>
  </div>
</article>

<style>
  .fiche { min-height: 0; overflow: auto; display: flex; flex-direction: column; gap: var(--e-4); }
  header { display: flex; align-items: flex-start; justify-content: space-between; gap: var(--e-4); }
  h2 { margin: 0 0 4px; font-size: var(--t-ecran); }
  p { margin: 0; }
  .tuiles { display: grid; grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr); gap: var(--e-4); align-items: start; }
  .colonne { display: flex; flex-direction: column; gap: var(--e-4); min-width: 0; }
  ul, ol { list-style: none; margin: 0; padding: 0; }
  b { font-weight: 550; color: var(--c-texte-fort); }
  small { display: block; font-size: var(--t-mini); color: var(--c-texte-doux); }
  .combien { flex: none; font-variant-numeric: tabular-nums; white-space: nowrap; color: var(--c-texte-fort); }

  .etapes li { display: flex; align-items: center; gap: var(--e-3); min-height: 48px; padding: 6px 10px; border-left: 2px solid transparent; color: var(--c-texte-doux); }
  .etapes .texte { flex: 1; min-width: 0; color: var(--c-texte); }
  .numero { flex: none; display: grid; place-items: center; width: 26px; height: 26px; border-radius: 50%; box-shadow: inset 0 0 0 1px var(--c-trait); font-size: var(--t-mini); font-variant-numeric: tabular-nums; color: var(--c-texte); }
  .etapes .encours { border-left-color: var(--c-accent); background: var(--c-accent-fond); color: var(--c-accent); }
  .encours .texte { color: var(--c-texte-fort); font-weight: 550; }
  .encours small { font-weight: 400; color: var(--c-accent-texte); }
  .encours .numero { box-shadow: inset 0 0 0 1px var(--c-accent); color: var(--c-accent); }
  .passee .texte { color: var(--c-texte-doux); }
  .passee .numero { color: var(--c-ok); }

  .demandes > li { padding: 12px 0; }
  .demandes > li + li { border-top: 1px solid var(--c-trait); }
  .demandes > li:last-child { padding-bottom: 0; }
  .tete { display: flex; align-items: center; gap: var(--e-3); }
  label.tete { cursor: pointer; }
  .tete b, .nom { flex: 1; min-width: 0; }
  .retrait { margin: 8px 0 0 48px; }
  .reuni .nom b, .livre .nom b { color: var(--c-texte-doux); font-weight: 400; }
  .demandes details { margin: 8px 0 0 48px; }
  summary { cursor: pointer; padding: 4px 0; font-size: var(--t-petit); }

  .objectifs li { display: flex; align-items: flex-start; gap: var(--e-2); padding: 5px 0; color: var(--c-accent); }
  .objectifs span { color: var(--c-texte); }
  .objectifs .fait { color: var(--c-ok); }
  .objectifs .fait span { color: var(--c-texte-doux); }

  .arret { display: flex; flex-direction: column; gap: 4px; align-items: stretch; }
  .arret + .arret { padding-top: var(--e-3); border-top: 1px solid var(--c-trait); }
  .arret .tete b { font-size: 1.1rem; }
  .arret button { align-self: flex-start; margin-top: 4px; }
  .achats li, .lieux li { display: flex; align-items: center; justify-content: space-between; gap: var(--e-3); padding: 6px 0; }
  .lieux li + li { border-top: 1px solid rgba(140, 185, 255, 0.1); }
  button { display: inline-flex; align-items: center; gap: 6px; }
  .gains li { padding: 4px 0; }
  .risque { color: var(--c-attention-texte); }
  .consigne { padding-top: 6px; white-space: pre-line; font-size: var(--t-petit); color: var(--c-texte-doux); }
  @media (max-width: 1250px) { .tuiles { grid-template-columns: minmax(0, 1fr); } }
</style>
