<script lang="ts">
  // Tournée de transport : les contrats de livraison acceptés, fusionnés en une suite d'arrêts.
  // Le jeu ne donne ni les lots ni le trajet d'un contrat : le joueur les recopie du contrat.
  import { onMount } from 'svelte';
  import { Tuile, formatDistance, formatNombre } from '@copilote/ui';
  import { contratFini, lireMontant, planifier, type Arret, type Contrat, type Lot } from '@copilote/session';
  import { etat } from '../lib/etat.svelte';
  import { carnet, enregistrerCarnet, nouvelId } from '../lib/session.svelte';
  import { chargerLieux, distanceLieux, lieuConnu, lieuxPrets, nomsDeLieux } from '../lib/lieux.svelte';

  onMount(() => { chargerLieux(); });

  const ici = $derived(etat.lieu?.chemin[etat.lieu.chemin.length - 1] ?? null);
  const noms = $derived(nomsDeLieux());
  const tournee = $derived(planifier(carnet.contrats, { depart: ici, capacite: carnet.capacite, distance: distanceLieux }));
  const enCours = $derived(carnet.contrats.filter((c) => !contratFini(c)));
  const finis = $derived(carnet.contrats.length - enCours.length);
  // Contrats acceptés dans le jeu et pas encore dans la tournée : proposés pour ne pas retaper le titre.
  // Deux contrats de transport ont souvent le même titre : il n'est proposé qu'une fois.
  const proposes = $derived([...new Set(etat.contrats.map((c) => c.titre).filter((t): t is string => !!t && !carnet.contrats.some((c) => c.nom === t)))]);

  const lotVide = (): Lot => ({ id: nouvelId(), marchandise: '', scu: 0, de: '', vers: '', charge: false, livre: false });
  function ajouterContrat(nom = '') {
    carnet.contrats.push({ id: nouvelId(), nom, recompense: 0, lots: [lotVide()] });
    enregistrerCarnet();
  }
  function retirerContrat(c: Contrat) {
    carnet.contrats = carnet.contrats.filter((x) => x.id !== c.id);
    enregistrerCarnet();
  }
  function ajouterLot(c: Contrat) {
    // Un contrat part souvent du même lieu : on reprend celui du lot d'avant.
    const dernier = c.lots[c.lots.length - 1];
    c.lots.push({ ...lotVide(), de: dernier?.de ?? '', marchandise: dernier?.marchandise ?? '' });
    enregistrerCarnet();
  }
  function retirerLot(c: Contrat, l: Lot) {
    c.lots = c.lots.filter((x) => x.id !== l.id);
    enregistrerCarnet();
  }
  function retirerFinis() {
    carnet.contrats = carnet.contrats.filter((c) => !contratFini(c));
    enregistrerCarnet();
  }
  const trouver = (ref: { contrat: string; lot: string }) => carnet.contrats.find((c) => c.id === ref.contrat)?.lots.find((l) => l.id === ref.lot);
  /** Coche tout ce qui se fait à cet arrêt : livré pour les lots à livrer, chargé pour les lots à prendre. */
  function arretFait(a: Arret) {
    for (const r of a.livrer) { const l = trouver(r); if (l) { l.charge = true; l.livre = true; } }
    for (const r of a.charger) { const l = trouver(r); if (l) l.charge = true; }
    enregistrerCarnet();
  }
  const nomContrat = (id: string) => { const c = carnet.contrats.find((x) => x.id === id); return c?.nom || `Contrat ${carnet.contrats.indexOf(c!) + 1}`; };
  /** Un nombre de SCU : la virgule et le point sont des décimales. */
  const nombre = (v: string) => Math.max(0, Number(v.replace(',', '.').replace(/[^\d.]/g, '')) || 0);
  const scu = (n: number) => String(Math.round(n * 100) / 100).replace('.', ',');
  const inconnu = (nom: string) => lieuxPrets() && nom.trim() !== '' && !lieuConnu(nom);
</script>

<datalist id="lieux-tournee">{#each noms as n (n)}<option value={n}></option>{/each}</datalist>

<div class="grille">
  <div class="contrats">
    <div class="barre">
      <button type="button" class="principal" onclick={() => ajouterContrat()}>Ajouter un contrat</button>
      {#each proposes.slice(0, 3) as t (t)}
        <button type="button" class="petit" onclick={() => ajouterContrat(t)} title="Contrat accepté dans le jeu">+ {t}</button>
      {/each}
      {#if finis}<button type="button" class="petit fin" onclick={retirerFinis}>{finis > 1 ? `Retirer les ${finis} contrats livrés` : 'Retirer le contrat livré'}</button>{/if}
    </div>
    {#each carnet.contrats as c, i (c.id)}
      <Tuile etiquette={c.nom || `Contrat ${i + 1}`} icone="contrat" note={contratFini(c) ? 'Livré' : null}>
        {#snippet outils()}<button type="button" class="petit" onclick={() => retirerContrat(c)}>Retirer</button>{/snippet}
        <div class="entete">
          <label class="large"><span>Nom du contrat</span><input type="text" bind:value={c.nom} onchange={enregistrerCarnet} placeholder="Comme dans le jeu" maxlength="80" /></label>
          <label><span>Récompense (aUEC)</span><input type="text" inputmode="numeric" value={c.recompense ? formatNombre(c.recompense) : ''} onchange={(e) => { c.recompense = lireMontant(e.currentTarget.value); enregistrerCarnet(); }} placeholder="0" /></label>
        </div>
        <table>
          <thead><tr><th>Marchandise</th><th class="n">SCU</th><th>À prendre à</th><th>À livrer à</th><th title="Le lot est dans la soute">Chargé</th><th>Livré</th><th></th></tr></thead>
          <tbody>
            {#each c.lots as l (l.id)}
              <tr class={{ livre: l.livre }}>
                <td><input type="text" bind:value={l.marchandise} onchange={enregistrerCarnet} placeholder="Ex. : titane" maxlength="40" /></td>
                <td class="n"><input type="text" inputmode="decimal" class="court" value={l.scu ? scu(l.scu) : ''} onchange={(e) => { l.scu = nombre(e.currentTarget.value); enregistrerCarnet(); }} placeholder="0" /></td>
                <td><input type="text" list="lieux-tournee" bind:value={l.de} onchange={enregistrerCarnet} placeholder="Lieu" class={{ inconnu: inconnu(l.de) }} title={inconnu(l.de) ? 'Lieu absent de la carte : pas de distance pour lui' : undefined} /></td>
                <td><input type="text" list="lieux-tournee" bind:value={l.vers} onchange={enregistrerCarnet} placeholder="Lieu" class={{ inconnu: inconnu(l.vers) }} title={inconnu(l.vers) ? 'Lieu absent de la carte : pas de distance pour lui' : undefined} /></td>
                <td><input type="checkbox" checked={l.charge} disabled={l.livre} onchange={(e) => { l.charge = e.currentTarget.checked; enregistrerCarnet(); }} aria-label="Chargé" /></td>
                <td><input type="checkbox" checked={l.livre} onchange={(e) => { l.livre = e.currentTarget.checked; if (l.livre) l.charge = true; enregistrerCarnet(); }} aria-label="Livré" /></td>
                <td><button type="button" class="petit" onclick={() => retirerLot(c, l)} disabled={c.lots.length <= 1} aria-label="Retirer le lot">×</button></td>
              </tr>
            {/each}
          </tbody>
        </table>
        <div><button type="button" class="petit" onclick={() => ajouterLot(c)}>Ajouter un lot</button></div>
      </Tuile>
    {:else}
      <div class="c-plaque">
        <p><strong>Aucun contrat de transport.</strong></p>
        <p class="c-legende">Quand tu acceptes plusieurs livraisons, recopie ici leurs lots (marchandise, SCU, où les prendre, où les livrer). L'app les fusionne en une seule suite d'arrêts, te dit quoi charger et quoi déposer à chaque arrêt, et combien de SCU tu as à bord.</p>
      </div>
    {/each}
  </div>

  <Tuile etiquette="Ordre des arrêts" icone="carte" ton="voix" note={tournee.arrets.length ? `${tournee.arrets.length} arrêt${tournee.arrets.length > 1 ? 's' : ''}` : null}>
    <div class="reglages">
      <label><span>Soute (SCU)</span><input type="text" inputmode="numeric" class="court" value={carnet.capacite?.toString() ?? ''} onchange={(e) => { carnet.capacite = Math.round(nombre(e.currentTarget.value)) || null; enregistrerCarnet(); }} placeholder="sans limite" /></label>
      <span class="c-legende">{ici ? `Départ : ${ici}, là où tu es.` : 'Position inconnue : l\'ordre part du premier lieu de prise.'}</span>
    </div>
    {#if tournee.arrets.length}
      <div class="totaux">
        <span><b class="c-n3">{scu(tournee.scuMax)}</b><span class="c-unite">SCU au plus à bord</span></span>
        {#if tournee.km !== null}<span><b class="c-n3">{formatDistance(tournee.km * 1000)}</b><span class="c-unite">de trajet connu</span></span>{/if}
        {#if tournee.recompense}<span><b class="c-n3 c-ton-ok">{formatNombre(tournee.recompense)}</b><span class="c-unite">aUEC à la clé</span></span>{/if}
      </div>
      <ol>
        {#each tournee.arrets as a, i (i)}
          <li class={{ prochain: i === 0 }}>
            <div class="arret">
              <span class="rang">{i + 1}</span>
              <strong>{a.lieu}</strong>
              {#if a.km !== null && a.km > 0}<span class="c-legende">{formatDistance(a.km * 1000)}</span>{/if}
              {#if i === 0}<button type="button" class="petit" onclick={() => arretFait(a)} title="Coche tout ce qui se fait ici">Arrêt fait</button>{/if}
            </div>
            {#if a.livrer.length}
              <div class="quoi"><span class="c-mot c-ton-ok">Livrer</span><span>{a.livrer.map((l) => `${scu(l.scu)} SCU ${l.marchandise || 'de marchandise'} (${nomContrat(l.contrat)})`).join(', ')}</span></div>
            {/if}
            {#if a.charger.length}
              <div class="quoi"><span class="c-mot c-ton-accent">Charger</span><span>{a.charger.map((l) => `${scu(l.scu)} SCU ${l.marchandise || 'de marchandise'} (${nomContrat(l.contrat)})`).join(', ')}</span></div>
            {/if}
            <span class="c-legende">En repartant : {scu(a.scuApres)} SCU à bord{carnet.capacite ? ` sur ${carnet.capacite}` : ''}</span>
          </li>
        {/each}
      </ol>
    {:else}
      <span class="c-vide">{carnet.contrats.length && !tournee.tropGros.length ? 'Tout est livré, ou il manque un lieu de livraison ou un nombre de SCU dans les lots.' : 'Les arrêts s\'affichent dès qu\'un lot est saisi.'}</span>
    {/if}
    {#if tournee.tropGros.length}
      <span class="c-mot c-ton-attention">Trop gros pour la soute : {tournee.tropGros.map((l) => `${scu(l.scu)} SCU ${l.marchandise}`).join(', ')}</span>
    {/if}
    <span class="c-legende">Ordre conseillé : à chaque pas, l'arrêt utile le plus proche, en chargeant toujours avant de livrer. Les distances viennent de la carte du jeu {etat.versionJeu ?? '5.0.0'} ; un lieu inconnu de la carte passe en dernier.</span>
  </Tuile>
</div>

<style>
  .grille { display: grid; grid-template-columns: minmax(0, 1.5fr) minmax(340px, 1fr); gap: var(--e-3); align-items: start; }
  .contrats { display: flex; flex-direction: column; gap: var(--e-3); min-width: 0; }
  .barre { display: flex; align-items: center; gap: var(--e-2); flex-wrap: wrap; }
  .barre .fin { margin-left: auto; }
  .entete { display: flex; gap: var(--e-3); }
  label { display: flex; flex-direction: column; gap: 4px; color: var(--c-texte-doux); font-size: var(--t-petit); }
  label.large { flex: 1; }
  table { width: 100%; border-collapse: collapse; }
  th { padding: 2px 6px 4px 0; text-align: left; font-size: var(--t-mini); font-weight: 600; letter-spacing: var(--capitales); text-transform: uppercase; color: var(--c-texte-doux); white-space: nowrap; }
  td { padding: 3px 6px 3px 0; }
  td input[type='text'] { width: 100%; min-width: 0; min-height: 34px; padding: 0 9px; }
  .n { width: 76px; }
  .court { width: 92px; text-align: right; }
  td .court { width: 100%; }
  tr.livre input[type='text'] { color: var(--c-texte-doux); text-decoration: line-through; }
  .inconnu { box-shadow: inset 0 0 0 1px var(--c-attention) !important; }
  .reglages { display: flex; align-items: end; gap: var(--e-3); }
  .totaux { display: flex; gap: var(--e-5); flex-wrap: wrap; padding: var(--e-2) 0; border-block: 1px solid var(--c-trait); }
  ol { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: var(--e-2); }
  li { display: flex; flex-direction: column; gap: 4px; padding: 9px 11px; border-radius: var(--r-moyen); background: var(--c-voile); }
  li.prochain { background: var(--c-accent-fond); box-shadow: inset 0 0 0 1px rgba(var(--rvb-accent), 0.45); }
  .arret { display: flex; align-items: center; gap: var(--e-3); }
  .arret strong { color: var(--c-texte-fort); font-size: var(--t-titre); font-weight: 600; }
  .arret button { margin-left: auto; }
  .rang { flex: none; display: grid; place-items: center; width: 24px; height: 24px; border-radius: 50%; box-shadow: inset 0 0 0 1px var(--c-trait-fort); font-size: var(--t-mini); font-weight: 600; }
  .quoi { display: grid; grid-template-columns: 68px 1fr; gap: var(--e-2); align-items: baseline; }
  @container (max-width: 1150px) { .grille { grid-template-columns: 1fr; } }
</style>
