<script lang="ts">
  // Calculateur de casse : la roche lue sur le panneau de scan du jeu (masse, résistance),
  // le vaisseau (reconnu par la télémétrie ou choisi), ses lasers et modules, un gadget.
  // `compact` : version panneau du tableau de bord (sans l'atelier d'équipement).
  import { Tuile, Pastille } from '@copilote/ui';
  import { calculer, lasersPourTaille, vaisseauDepuisNom, type Tete } from '@copilote/minage';
  import { etat } from '../lib/etat.svelte';
  import { api } from '../lib/api';
  import { minage, enregistrerMinage, equipement, changerEquipement, paquet } from '../lib/minage.svelte';

  let { compact = false }: { compact?: boolean } = $props();

  // Lecture auto : toutes les 1,5 s pendant que l'écran est ouvert et le mode minage actif
  // (ou télémétrie absente). Trois lectures vides de suite = roche plus visée : on efface.
  let etatLecture = $state<'arret' | 'cherche' | 'lu' | 'erreur'>('arret');
  let messageLecture = $state('');
  $effect(() => {
    if (!minage.lectureAuto) { etatLecture = 'arret'; return; }
    const actif = () => etat.operateur === 'minage' || etat.connexions.telemetrie !== 'connectee';
    let vides = 0;
    let occupe = false;
    const tour = async () => {
      if (occupe || !actif()) return;
      occupe = true;
      try {
        const s = await api.lireScan();
        if (s) {
          vides = 0;
          etatLecture = 'lu';
          if (s.masse !== minage.masse || s.resistance !== minage.resistance) {
            minage.masse = s.masse;
            minage.resistance = s.resistance;
            minage.instabilite = s.instabilite ?? 0;
            minage.depuisEcran = true;
            enregistrerMinage();
          }
        } else {
          etatLecture = 'cherche';
          if (++vides >= 3 && minage.depuisEcran) {
            minage.masse = 0; minage.resistance = 0; minage.instabilite = 0; minage.depuisEcran = false;
            enregistrerMinage();
          }
        }
      } catch (e) {
        etatLecture = 'erreur';
        messageLecture = String(e);
      } finally {
        occupe = false;
      }
    };
    const premier = setTimeout(tour, 0);
    const id = setInterval(tour, 1500);
    return () => { clearTimeout(premier); clearInterval(id); };
  });

  // Saisie au clavier : Entrée passe au champ suivant, Échap efface la roche.
  function clavier(e: KeyboardEvent) {
    const champs = [...(e.currentTarget as HTMLElement).closest('.roche')!.querySelectorAll('input')];
    const i = champs.indexOf(e.target as HTMLInputElement);
    if (e.key === 'Enter' && i >= 0) {
      e.preventDefault();
      (champs[i + 1] ?? champs[0]).focus();
      (champs[i + 1] ?? champs[0]).select();
    } else if (e.key === 'Escape') {
      minage.masse = 0; minage.resistance = 0; minage.instabilite = 0; minage.depuisEcran = false;
      enregistrerMinage();
      champs[0].focus();
    }
  }
  function saisie() {
    minage.depuisEcran = false;
    enregistrerMinage();
  }

  const detecte = $derived(vaisseauDepuisNom(paquet, etat.vaisseau?.nom));
  const vaisseauId = $derived(minage.vaisseau || detecte || 'misc_prospector');
  const vaisseau = $derived(paquet.vaisseaux.find((v) => v.id === vaisseauId));
  const tetes = $derived(equipement(vaisseauId));
  const r = $derived(calculer(paquet, tetes, { masse: minage.masse, resistance: minage.resistance }, minage.gadget || null));
  const nomLaser = (id: string) => paquet.lasers.find((l) => l.id.toLowerCase() === id.toLowerCase())?.nom?.replace(' Mining Laser', '') ?? id;
  const nomGadget = (id: string | null) => paquet.gadgets.find((g) => g.id === id)?.nom ?? '';
  const pct = (x: number | null) => (x == null || !isFinite(x) ? '—' : `${Math.round(x * 100)} %`);

  const LIBELLES = {
    vide: ['Scanne une roche', 'Tape la masse et la résistance du panneau de scan.'],
    cassable: ['Cassable', ''],
    juste: ['Tout juste', 'Presque à fond : vise le haut de la zone verte.'],
    trop_fort: ['Trop puissant', 'Même au minimum, ça déborde : tire par petites rafales.'],
    a_plusieurs: ['À plusieurs lasers', 'Tous les lasers ensemble, au même réglage.'],
    impossible: ['Impossible', 'Pas assez de puissance : laisse-la, ou viens à plusieurs.'],
  } as const;
  const ton = $derived(({ vide: 'neutre', cassable: 'ok', juste: 'accent', trop_fort: 'accent', a_plusieurs: 'accent', impossible: 'danger' } as const)[r.verdict]);

  function taille(): number {
    const l = paquet.lasers.find((x) => x.id.toLowerCase() === (vaisseau?.lasers_par_defaut[0] ?? '').toLowerCase());
    return l?.taille ?? 1;
  }
  function modifierTete(i: number, t: Partial<Tete>) {
    const copie = tetes.map((x) => ({ ...x, modules: [...x.modules] }));
    copie[i] = { ...copie[i], ...t };
    const l = paquet.lasers.find((x) => x.id.toLowerCase() === copie[i].laser.toLowerCase());
    copie[i].modules = copie[i].modules.slice(0, l?.emplacements_modules ?? 0);
    changerEquipement(vaisseauId, copie);
  }
  function modifierModule(i: number, j: number, id: string) {
    const m = [...tetes[i].modules];
    m[j] = id;
    modifierTete(i, { modules: m.filter((x, k) => x || k < j) });
  }
  const emplacements = (laser: string) => paquet.lasers.find((x) => x.id.toLowerCase() === laser.toLowerCase())?.emplacements_modules ?? 0;
</script>

<Tuile etiquette="Minage · casse">
  <div class="haut">
    <label>Vaisseau
      <select bind:value={minage.vaisseau} onchange={enregistrerMinage}>
        <option value="">{detecte ? `Celui du jeu (${paquet.vaisseaux.find((v) => v.id === detecte)?.nom})` : 'Celui du jeu (pas reconnu)'}</option>
        {#each paquet.vaisseaux as v (v.id)}<option value={v.id}>{v.nom}</option>{/each}
      </select>
    </label>
  </div>

  <div class="lecture">
    <label class="case"><input type="checkbox" bind:checked={minage.lectureAuto} onchange={enregistrerMinage} /> Lecture auto du scan à l'écran</label>
    {#if minage.lectureAuto}
      <Pastille ton={etatLecture === 'lu' ? 'ok' : etatLecture === 'erreur' ? 'danger' : 'neutre'}>
        {etatLecture === 'lu' ? 'Scan lu' : etatLecture === 'erreur' ? 'Lecture impossible' : 'Vise une roche et scanne-la'}
      </Pastille>
      {#if etatLecture === 'erreur'}<span class="doux">{messageLecture}</span>{/if}
    {/if}
  </div>

  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div class="roche" onkeydown={clavier}>
    <label>Masse (kg){#if minage.depuisEcran}<small> · lue à l'écran</small>{/if}<input type="number" inputmode="numeric" min="0" step="1" bind:value={minage.masse} oninput={saisie} /></label>
    <label>Résistance (%)<input type="number" inputmode="numeric" min="0" max="100" step="1" bind:value={minage.resistance} oninput={saisie} /></label>
    <label>Instabilité<input type="number" inputmode="decimal" min="0" step="0.01" bind:value={minage.instabilite} oninput={saisie} /></label>
    <label>Gadget
      <select bind:value={minage.gadget} onchange={enregistrerMinage}>
        <option value="">Aucun</option>
        {#each paquet.gadgets as g (g.id)}<option value={g.id}>{g.nom}</option>{/each}
      </select>
    </label>
  </div>
  <p class="aide">Tape la masse, Entrée, la résistance, Entrée… Échap efface la roche.</p>

  <div class="verdict {ton}" aria-live="polite">
    <strong>{LIBELLES[r.verdict][0]}</strong>
    {#if r.gaz != null && r.verdict !== 'vide'}<span class="gaz">Gaz {pct(Math.min(r.gaz, 9.99))}</span>{/if}
    <span class="sous">{r.verdict === 'impossible' && r.gadgetConseille ? `Avec un ${nomGadget(r.gadgetConseille)}, ça passe.` : LIBELLES[r.verdict][1]}</span>
    {#if r.verdict !== 'vide'}
      <div class="barre"><i style:width={`${Math.min(100, (r.gaz ?? 0) * 100)}%`}></i></div>
    {/if}
  </div>

  {#if r.verdict !== 'vide'}
    <ul class="tetes">
      {#each r.tetes as t (t.index)}
        <li class={{ choisie: r.choisies.includes(t.index) }}>{nomLaser(t.laser.id)} : {t.gaz > 9 ? 'bien trop faible' : pct(t.gaz)}</li>
      {/each}
    </ul>
  {/if}

  {#if !compact}
    <details open>
      <summary>Équipement du {vaisseau?.nom ?? 'vaisseau'} (le jeu ne dit pas ce qui est monté : à régler une fois)</summary>
      {#each tetes as t, i (i)}
        <div class="tete">
          <span class="poste">{tetes.length > 1 ? `Laser ${i + 1}` : 'Laser'}</span>
          <select value={t.laser} onchange={(e) => modifierTete(i, { laser: e.currentTarget.value })}>
            {#each lasersPourTaille(paquet, taille()) as l (l.id)}<option value={l.id.toLowerCase()}>{l.nom?.replace(' Mining Laser', '')} · {l.puissance}</option>{/each}
          </select>
          {#each Array(emplacements(t.laser)) as _, j (j)}
            <select value={t.modules[j] ?? ''} onchange={(e) => modifierModule(i, j, e.currentTarget.value)}>
              <option value="">Module vide</option>
              {#each paquet.modules as m (m.id)}<option value={m.id}>{m.nom?.replace(' Module', '')}{m.actif ? ' (actif)' : ''}</option>{/each}
            </select>
          {/each}
          {#if tetes.length > 1}
            <label class="case"><input type="checkbox" checked={!t.eteinte} onchange={(e) => modifierTete(i, { eteinte: !e.currentTarget.checked })} /> en jeu</label>
          {/if}
        </div>
      {/each}
      <button type="button" onclick={() => changerEquipement(vaisseauId, [])}>Revenir à l'équipement d'origine</button>
    </details>
  {/if}
  <p class="note">
    <Pastille ton="neutre">Données {paquet.version_jeu}</Pastille>
    Lasers et modules lus dans les fichiers du jeu. Le calcul de casse suit le modèle des outils communautaires : à confirmer sur quelques roches.
  </p>
</Tuile>

<style>
  label { display: flex; flex-direction: column; gap: 4px; color: var(--c-texte-doux); font-size: var(--t-petit); }
  select, input { min-height: 40px; padding: 0 var(--e-2); border-radius: var(--r-moyen); border: 1px solid var(--c-trait-fort); background: var(--c-fond); color: var(--c-texte); font: inherit; font-size: 1rem; }
  .roche { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: var(--e-3); }
  .roche input { font-family: var(--police-chiffres); font-size: 1.3rem; }
  .verdict { border: 1px solid var(--c-trait); border-radius: var(--r-moyen); padding: var(--e-3); display: grid; grid-template-columns: 1fr auto; gap: 4px var(--e-3); align-items: baseline; }
  .verdict strong { font-size: 1.6rem; font-family: var(--police-titre, inherit); }
  .verdict .gaz { font-family: var(--police-chiffres); font-size: 1.4rem; }
  .verdict .sous { grid-column: 1 / -1; color: var(--c-texte-doux); }
  .verdict.ok { border-color: var(--c-ok, #5bd6a0); }
  .verdict.accent { border-color: var(--c-accent); }
  .verdict.danger { border-color: var(--c-danger); }
  .barre { grid-column: 1 / -1; height: 8px; border-radius: 4px; background: var(--c-trait); overflow: hidden; }
  .barre i { display: block; height: 100%; background: var(--c-accent); transition: width 0.3s ease; }
  .tetes { margin: 0; padding: 0; list-style: none; display: flex; flex-wrap: wrap; gap: var(--e-3); color: var(--c-texte-doux); }
  .tetes .choisie { color: var(--c-texte); font-weight: 600; }
  .tete { display: flex; flex-wrap: wrap; gap: var(--e-2); align-items: center; margin: var(--e-2) 0; }
  .poste { min-width: 70px; color: var(--c-texte-doux); }
  .case { flex-direction: row; align-items: center; }
  summary { cursor: pointer; color: var(--c-texte-doux); margin-top: var(--e-2); }
  button { min-height: 40px; padding: 0 var(--e-3); border-radius: var(--r-moyen); border: 1px solid var(--c-trait-fort); background: var(--c-surface); color: var(--c-texte); font: inherit; cursor: pointer; }
  .lecture { display: flex; gap: var(--e-3); align-items: center; flex-wrap: wrap; }
  .aide { margin: 0; color: var(--c-texte-discret); font-size: var(--t-petit); }
  .doux { color: var(--c-texte-doux); }
  label small { color: var(--c-ok, #5bd6a0); }
  .note { margin: 0; color: var(--c-texte-discret); font-size: var(--t-petit); display: flex; gap: var(--e-2); align-items: center; flex-wrap: wrap; }
</style>
