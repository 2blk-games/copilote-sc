<script lang="ts">
  // Partage des gains entre équipiers. Tout est saisi ici et reste sur ce PC : l'app ne connaît
  // pas tes équipiers, ne leur envoie rien et ne fait aucun virement. Tu fais les virements en jeu.
  import { Tuile, formatEcart, formatNombre } from '@copilote/ui';
  import { bilan, partager, type SessionJeu } from '@copilote/session';
  import { horloge } from '../lib/etat.svelte';
  import { carnet, enregistrerCarnet } from '../lib/session.svelte';

  let { sessions }: { sessions: SessionJeu[] } = $props();
  let copie = $state(false);

  const derniere = $derived(sessions[sessions.length - 1] ?? null);
  const netSession = $derived(derniere ? bilan(derniere, horloge.maintenant).net : null);
  const resultat = $derived(partager(carnet.gains, carnet.frais, carnet.equipage, carnet.caisse));

  function ajouter() {
    carnet.equipage.push({ nom: `Équipier ${carnet.equipage.length}`, parts: 1 });
    enregistrerCarnet();
  }
  function retirer(i: number) {
    carnet.equipage.splice(i, 1);
    if (carnet.caisse >= carnet.equipage.length) carnet.caisse = 0;
    else if (carnet.caisse > i) carnet.caisse--;
    enregistrerCarnet();
  }
  function parts(i: number, delta: number) {
    carnet.equipage[i].parts = Math.max(0, Math.round((carnet.equipage[i].parts + delta) * 2) / 2);
    enregistrerCarnet();
  }
  const entier = (v: string) => Math.max(0, Math.round(Number(v.replace(/[^\d.]/g, '')) || 0));

  async function copier() {
    const lignes = [`Partage de ${formatNombre(resultat.aPartager)} aUEC` + (carnet.frais ? ` (frais de ${formatNombre(carnet.frais)} aUEC déjà remboursés)` : '')];
    for (const l of resultat.lignes) lignes.push(`${l.nom} : ${formatNombre(l.montant)} aUEC` + (l.parts !== 1 ? ` (${l.parts} parts)` : ''));
    await navigator.clipboard.writeText(lignes.join('\n').replace(/\u202f/g, ' '));
    copie = true;
    setTimeout(() => (copie = false), 2500);
  }
</script>

<div class="grille">
  <Tuile etiquette="À partager" icone="solde">
    <label><span>Gains de la sortie</span>
      <span class="champ"><input type="text" inputmode="numeric" value={formatNombre(carnet.gains)} onchange={(e) => { carnet.gains = entier(e.currentTarget.value); enregistrerCarnet(); }} /><span class="c-unite">aUEC</span></span>
    </label>
    {#if netSession !== null && netSession > 0 && netSession !== carnet.gains}
      <button type="button" class="lien" onclick={() => { carnet.gains = netSession; enregistrerCarnet(); }}>Reprendre le résultat de la session ({formatEcart(netSession)})</button>
    {/if}
    <label><span>Frais à rembourser d'abord</span>
      <span class="champ"><input type="text" inputmode="numeric" value={formatNombre(carnet.frais)} onchange={(e) => { carnet.frais = entier(e.currentTarget.value); enregistrerCarnet(); }} /><span class="c-unite">aUEC</span></span>
    </label>
    <span class="c-legende">Carburant, réparations, mise de départ : remboursés à celui qui tient la caisse avant le partage.</span>
    <div class="total"><span class="c-legende">Reste à partager</span><span><b class="c-n2">{formatNombre(resultat.aPartager)}</b><span class="c-unite">aUEC</span></span></div>
  </Tuile>

  <Tuile etiquette="Équipage" icone="siege" note={`${carnet.equipage.length} à bord`}>
    {#snippet outils()}<button type="button" class="petit" onclick={copier} disabled={!resultat.aPartager}>{copie ? 'Copié' : 'Copier le partage'}</button>{/snippet}
    <table class="c-tableau">
      <thead><tr><th>Nom</th><th>Parts</th><th title="Celui qui a reçu l'argent dans le jeu">Caisse</th><th class="nombre">Sa part</th><th class="nombre">À lui virer</th><th></th></tr></thead>
      <tbody>
        {#each carnet.equipage as m, i (i)}
          <tr>
            <td><input type="text" class="nom" bind:value={m.nom} onchange={enregistrerCarnet} aria-label="Nom de l'équipier" /></td>
            <td>
              <span class="parts">
                <button type="button" class="petit" onclick={() => parts(i, -0.5)} disabled={m.parts <= 0} aria-label="Moins de parts">−</button>
                <b>{String(m.parts).replace('.', ',')}</b>
                <button type="button" class="petit" onclick={() => parts(i, 0.5)} aria-label="Plus de parts">+</button>
              </span>
            </td>
            <td><input type="radio" name="caisse" checked={carnet.caisse === i} onchange={() => { carnet.caisse = i; enregistrerCarnet(); }} aria-label="Tient la caisse" /></td>
            <td class="nombre"><b>{formatNombre(resultat.lignes[i]?.montant ?? 0)}</b></td>
            <td class="nombre">{carnet.caisse === i ? 'garde sa part' : formatNombre(resultat.lignes[i]?.aVirer ?? 0)}</td>
            <td><button type="button" class="petit" onclick={() => retirer(i)} disabled={carnet.equipage.length <= 1} aria-label="Retirer {m.nom}">Retirer</button></td>
          </tr>
        {/each}
      </tbody>
    </table>
    <div><button type="button" onclick={ajouter}>Ajouter un équipier</button></div>
    <span class="c-legende">Une part et demie pour le pilote, zéro pour un passager : règle les parts comme vous l'avez décidé. L'app ne fait aucun virement et n'envoie rien à personne : fais les virements dans le jeu, puis colle le partage à ton équipage si tu veux.</span>
  </Tuile>
</div>

<style>
  .grille { display: grid; grid-template-columns: minmax(300px, 380px) minmax(0, 1fr); gap: var(--e-3); align-items: start; }
  label { display: flex; flex-direction: column; gap: 4px; color: var(--c-texte-doux); font-size: var(--t-petit); }
  .champ { display: flex; align-items: center; gap: var(--e-2); }
  .champ input { flex: 1; min-width: 0; text-align: right; font-size: var(--t-titre); font-variant-numeric: tabular-nums; }
  .total { display: flex; align-items: baseline; justify-content: space-between; padding-top: var(--e-2); border-top: 1px solid var(--c-trait); }
  .total b { color: var(--c-ok); }
  .nom { width: 100%; min-width: 120px; }
  .parts { display: inline-flex; align-items: center; gap: var(--e-2); }
  .parts b { min-width: 28px; text-align: center; font-variant-numeric: tabular-nums; }
  input[type='radio'] { width: 18px; height: 18px; accent-color: var(--c-accent); }
  .lien { align-self: start; }
  @container (max-width: 900px) { .grille { grid-template-columns: 1fr; } }
</style>
