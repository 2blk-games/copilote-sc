<script lang="ts">
  // « Ta situation » : le vaisseau, la position, la mise et les zones, en une bande au-dessus des résultats.
  // Le vaisseau piloté, la position et le solde sont repris du jeu quand il les donne ; le reste se règle ici.
  // Les réglages qu'on ne touche presque jamais sont repliés derrière « Réglages fins ».
  import { ListeDeroulante, Onglets, formatNombre } from '@copilote/ui';
  import { etat } from '../lib/etat.svelte';
  import { ZONES } from '../lib/zones';
  import { ecarter } from '../lib/session-trading.svelte';
  import { chargerMarche, choisirPosition, choisirVaisseau, enregistrerTrading, marche, reglagesTrading as r, suivreVaisseau, trading } from '../lib/marche.svelte';

  /** `replie` : une route est en cours, la bande se résume à une ligne tant qu'on ne demande pas à la modifier. */
  let { replie = false }: { replie?: boolean } = $props();
  let ouverte = $state(false);
  let fins = $state(false);
  $effect(() => suivreVaisseau(etat.vaisseau?.classe ?? trading.suivi.shipClass));

  const vaisseaux = $derived([{ id: '', nom: 'Autre vaisseau (soute réglée à la main)' }, ...trading.flotte.map((v) => ({ id: String(v.id), nom: `${v.name} · ${formatNombre(v.scu)} SCU` }))]);
  const SYSTEMES = ['Stanton', 'Nyx', 'Pyro'];
  const lieux = $derived.by(() => {
    const ts = [...(trading.donnees?.terms.values() ?? [])]
      .filter((t) => t.is_available_live && SYSTEMES.slice(0, r.zone + 1).includes(t.star_system_name ?? ''))
      .sort((a, b) => SYSTEMES.indexOf(a.star_system_name ?? '') - SYSTEMES.indexOf(b.star_system_name ?? '') || (a.orbit_name ?? '').localeCompare(b.orbit_name ?? '') || (a.nickname ?? '').localeCompare(b.nickname ?? ''));
    return [
      { id: 'auto', nom: trading.detecte ? `Là où je suis : ${trading.detecte.nickname}` : 'Là où je suis (pas encore détecté)' },
      { id: '', nom: 'Peu importe' },
      ...ts.map((t) => ({ id: String(t.id), nom: `${t.nickname} (${t.orbit_name})` })),
    ];
  });
  const position = $derived(trading.posAuto ? 'auto' : String(r.pos ?? ''));
  const AIDE_ZONE = ['Sans les terminaux hors-la-loi.', 'Mise plafonnée sur les routes par Nyx.', 'Hors-la-loi compris, mise plafonnée.'];
  const CAISSES = [32, 24, 16, 8, 4, 2, 1].map((n) => ({ id: String(n), nom: `${n} SCU` }));

  const ecartes = $derived([
    ...(r.avoidC ?? []).map((id) => ({ quoi: 'marchandise' as const, id, nom: trading.donnees?.comms.get(id)?.name ?? `Marchandise ${id}` })),
    ...(r.avoidT ?? []).map((id) => ({ quoi: 'terminal' as const, id, nom: trading.donnees?.terms.get(id)?.nickname ?? `Terminal ${id}` })),
  ]);
  const ouEstTu = $derived(trading.reglages.pos ? (trading.donnees?.terms.get(Number(trading.reglages.pos))?.nickname ?? 'position inconnue') : 'position non comptée');
  const q = $derived(trading.quantum);
  const aideVaisseau = $derived(
    q.qn ? `quantum mesuré sur ${q.qn} saut${q.qn > 1 ? 's' : ''} : ${formatNombre((q.qeff / 60) * 1e6)} km/s`
    : r.ship ? (r.qspeed ? `quantum à ${formatNombre((r.qspeed / 60) * 1e6)} km/s` : 'vitesse quantum moyenne')
    : 'réglable à la main',
  );
  const depuis = $derived(trading.donnees?.at ? Math.round((trading.top - trading.donnees.at) / 60000) : null);

  /** Un montant saisi : on garde les chiffres (« 1 000 000 », « 1000000 »…), jamais moins que `min`. */
  function nombre(e: Event, champ: 'cap' | 'budget' | 'wallet' | 'riskcap' | 'reserve', min: number) {
    const v = Number((e.currentTarget as HTMLInputElement).value.replace(/[^\d]/g, ''));
    r[champ] = Number.isFinite(v) && v >= min ? v : min;
    (e.currentTarget as HTMLInputElement).value = formatNombre(r[champ] ?? 0);
    enregistrerTrading();
  }
</script>

{#if replie && !ouverte}
<section class="situation resume c-plaque" aria-label="Ta situation">
  <p>
    <b>{r.shipName || 'Vaisseau réglé à la main'}</b> · {formatNombre(r.cap)} SCU<span class="sep"></span>{ouEstTu}<span class="sep"></span>{r.budget > 0 ? `mise ${formatNombre(r.budget)} aUEC` : 'mise : tout le solde'}<span class="sep"></span>{ZONES[r.zone]?.nom.replace('+ ', 'jusqu\'à ')}
  </p>
  <span class={['c-legende', { 'c-ton-attention': !!marche.erreur }]} role="status">{#if marche.erreur}UEX ne répond pas : prix gardés.{:else if depuis != null}Prix lus il y a {depuis < 1 ? "moins d'1" : depuis} min.{/if}</span>
  <button type="button" class="petit" disabled={marche.charge} onclick={chargerMarche}>{marche.charge ? 'Lecture…' : 'Actualiser'}</button>
  <button type="button" class="petit" onclick={() => (ouverte = true)}>Modifier</button>
</section>
{:else}
<section class="situation c-plaque" aria-label="Ta situation">
  <div class="rang">
    <div class="champ large">
      <span class="c-mot">Vaisseau</span>
      <ListeDeroulante nom="Vaisseau" choix={vaisseaux} value={String(r.ship ?? '')} onchange={(id) => choisirVaisseau(id ? Number(id) : '')} />
      <span class="c-legende">{formatNombre(r.cap)} SCU · caisses de {r.maxbox} SCU au plus · {aideVaisseau}</span>
    </div>
    <div class="champ large">
      <span class="c-mot">Je suis à</span>
      <ListeDeroulante nom="Je suis à" choix={lieux} value={position} onchange={choisirPosition} />
      <span class="c-legende">{position === '' || (position === 'auto' && !trading.detecte) ? 'Trajet vers le départ non compté.' : 'Trajet vers le départ compté dans chaque route.'}</span>
    </div>
    <div class="champ">
      <label class="c-mot" for="tr-mise">Mise par trajet</label>
      <div class="avec-unite"><input id="tr-mise" type="text" inputmode="numeric" autocomplete="off" value={formatNombre(r.budget)} onchange={(e) => nombre(e, 'budget', 0)} /><span class="c-unite">aUEC</span></div>
      <span class="c-legende">
        {#if trading.soldeDuJeu}Solde lu dans le jeu : {formatNombre(etat.solde!.aUEC)}.{:else if (r.wallet ?? 0) > 0}Solde saisi : {formatNombre(r.wallet ?? 0)}.{:else}0 = tout le solde.{/if}
      </span>
    </div>
    <div class="champ">
      <span class="c-mot">Zones</span>
      <Onglets nom="Zones autorisées" choix={ZONES} actif={String(r.zone)} onchoisir={(id) => { r.zone = Number(id); enregistrerTrading(); }} />
      <span class="c-legende">{AIDE_ZONE[r.zone]}</span>
    </div>
    <div class="actions">
      <button type="button" class={['petit', { actif: fins }]} aria-expanded={fins} onclick={() => (fins = !fins)}>Réglages fins</button>
      {#if replie}<button type="button" class="petit" onclick={() => (ouverte = false)}>Replier</button>{/if}
      <button type="button" class="petit" disabled={marche.charge} onclick={chargerMarche}>{marche.charge ? 'Lecture…' : 'Actualiser'}</button>
      <span class={['c-legende', { 'c-ton-attention': !!marche.erreur }]} role="status">
        {#if marche.erreur}UEX ne répond pas ({marche.erreur}){depuis != null ? ' : prix gardés' : ''}.{:else if depuis != null}Prix lus il y a {depuis < 1 ? "moins d'1" : depuis} min.{/if}
      </span>
    </div>
  </div>
  {#if fins}
    <div class="rang fins">
      <div class="champ">
        <label class="c-mot" for="tr-soute">Soute</label>
        <div class="avec-unite"><input id="tr-soute" type="text" inputmode="numeric" autocomplete="off" value={formatNombre(r.cap)} onchange={(e) => nombre(e, 'cap', 1)} /><span class="c-unite">SCU</span></div>
      </div>
      <div class="champ">
        <span class="c-mot">Plus grande caisse</span>
        <ListeDeroulante nom="Plus grande caisse acceptée par le vaisseau" choix={CAISSES} value={String(r.maxbox)} onchange={(id) => { r.maxbox = Number(id) || 32; enregistrerTrading(); }} />
      </div>
      {#if !trading.soldeDuJeu}
        <div class="champ">
          <label class="c-mot" for="tr-solde">Solde en jeu</label>
          <div class="avec-unite"><input id="tr-solde" type="text" inputmode="numeric" autocomplete="off" value={formatNombre(r.wallet ?? 0)} onchange={(e) => nombre(e, 'wallet', 0)} /><span class="c-unite">aUEC</span></div>
        </div>
      {/if}
      <div class="champ">
        <label class="c-mot" for="tr-reserve">Réserve à ne pas engager</label>
        <div class="avec-unite"><input id="tr-reserve" type="text" inputmode="numeric" autocomplete="off" value={formatNombre(r.reserve ?? 0)} onchange={(e) => nombre(e, 'reserve', 0)} /><span class="c-unite">aUEC</span></div>
      </div>
      {#if r.zone > 0}
        <div class="champ">
          <label class="c-mot" for="tr-risque">Mise en zone à risque</label>
          <div class="avec-unite"><input id="tr-risque" type="text" inputmode="numeric" autocomplete="off" value={formatNombre(r.riskcap)} onchange={(e) => nombre(e, 'riskcap', 0)} /><span class="c-unite">aUEC</span></div>
        </div>
      {/if}
      <div class="cases">
        <label><input type="checkbox" bind:checked={r.auto} onchange={enregistrerTrading} /> Chargement automatique seulement (plus rapide)</label>
        <label><input type="checkbox" bind:checked={r.gate} onchange={enregistrerTrading} /> Éviter les stations de portail de saut</label>
        <label><input type="checkbox" bind:checked={r.hidelow} onchange={enregistrerTrading} /> Masquer les routes au stock incertain</label>
      </div>
      {#if ecartes.length}
        <div class="ecartes">
          <span class="c-mot">Ne plus proposer</span>
          {#each ecartes as e (e.quoi + e.id)}
            <button type="button" class="petit" title="Proposer de nouveau" onclick={() => ecarter(e.quoi, e.id, false)}>{e.nom} ✕</button>
          {/each}
        </div>
      {/if}
    </div>
  {/if}
</section>
{/if}

<style>
  .situation { flex: none; display: flex; flex-direction: column; gap: var(--e-4); padding: var(--e-4) var(--e-5); }
  .resume { flex-direction: row; align-items: center; gap: var(--e-4); padding-block: 10px; }
  .resume p { flex: 1; min-width: 0; margin: 0; font-size: var(--t-petit); color: var(--c-texte); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .resume b { color: var(--c-texte-fort); font-weight: 600; }
  .sep { display: inline-block; width: 1px; height: 12px; margin: 0 12px; background: var(--c-trait-fort); vertical-align: -1px; }
  .ecartes { flex: 1 1 100%; display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
  .rang { display: grid; grid-template-columns: minmax(250px, 1.5fr) minmax(230px, 1.3fr) minmax(180px, 0.9fr) max-content max-content; align-items: start; gap: var(--e-4) var(--e-5); }
  .rang.fins { display: flex; flex-wrap: wrap; padding-top: var(--e-4); border-top: 1px solid var(--c-trait); animation: c-ouverture var(--duree) var(--courbe); }
  .champ { min-width: 0; display: flex; flex-direction: column; gap: 7px; }
  .champ .c-legende { line-height: 1.35; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .champ :global(.rangee) { flex-wrap: nowrap; }
  .fins .champ { flex: 0 1 200px; }
  .avec-unite { display: flex; align-items: center; gap: 8px; }
  .avec-unite input { flex: 1; min-width: 0; width: 100%; font-variant-numeric: tabular-nums; }
  .avec-unite .c-unite { margin: 0; }
  .actions { display: grid; grid-template-columns: auto auto; gap: 7px 8px; padding-top: 22px; }
  .actions .c-legende { grid-column: 1 / -1; line-height: 1.35; max-width: 230px; }
  .cases { flex: 1 1 320px; display: flex; flex-direction: column; gap: 10px; padding-top: 22px; }
  .cases label { display: flex; align-items: center; gap: 10px; font-size: var(--t-petit); cursor: pointer; }
  @media (max-width: 1500px) {
    .rang { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  }
</style>
