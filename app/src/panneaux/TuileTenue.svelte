<script lang="ts">
  // La tenue portée : la température dehors contre ce qu'elle supporte, ce qu'elle arrête, zone par zone.
  import { Alerte, Tuile } from '@copilote/ui';
  import { NOMS_ZONES, type AlerteTenue, type BilanTenue } from '@copilote/equipement';

  let { bilan, alerte, dehors, annoncee }: { bilan: BilanTenue | null; alerte: AlerteTenue | null; dehors: number | null; annoncee: boolean } = $props();

  const nombre = (x: number) => Math.round(x).toLocaleString('fr-FR').replace('-', '−');
  const pc = (x: number | undefined) => (x === undefined ? '—' : `${Math.round(x * 100)} %`);
  const CLASSES = { legere: 'légère', moyenne: 'moyenne', lourde: 'lourde' };
  const ORIGINES = { mesure: 'Mesuré par le jeu', releve: 'D\'après tes relevés', estime: 'Estimation' };

  // L'échelle du thermomètre : la plage large, et la température dehors si elle en sort.
  const echelle = $derived.by(() => {
    const l = bilan?.plageLarge;
    if (!l) return null;
    const bas = Math.min(l.min, dehors ?? l.min), haut = Math.max(l.max, dehors ?? l.max), marge = (haut - bas) * 0.06;
    return { bas: bas - marge, etendue: haut - bas + 2 * marge };
  });
  const x = (t: number) => (echelle ? ((t - echelle.bas) / echelle.etendue) * 100 : 0);
</script>

<Tuile etiquette="Ta tenue" icone="coque">
  {#if bilan?.plage && bilan.plageLarge}
    {#if alerte}<Alerte ton={alerte.ton}><b>{alerte.titre}</b><br />{alerte.texte}{#if alerte.origine !== 'mesure'}<br /><small>{ORIGINES[alerte.origine]}</small>{/if}</Alerte>{/if}
    <div class="temperature">
      <span class="nom" title="Le jeu ne dit pas comment il combine les pièces d'une tenue : l'app donne la plage de la zone la plus fragile.">Tenue entière</span>
      <span class="valeur">{nombre(bilan.plage.min)} à {nombre(bilan.plage.max)}<small> °C</small></span>
      <div class="thermo" role="img" aria-label="Ta tenue tient de {nombre(bilan.plage.min)} à {nombre(bilan.plage.max)} °C{dehors === null ? '' : `, il fait ${nombre(dehors)} °C dehors`}">
        <i class="large" style:left="{x(bilan.plageLarge.min)}%" style:width="{x(bilan.plageLarge.max) - x(bilan.plageLarge.min)}%"></i>
        <i class="sure" style:left="{x(bilan.plage.min)}%" style:width="{Math.max(0, x(bilan.plage.max) - x(bilan.plage.min))}%"></i>
        {#if dehors !== null}<b class={alerte?.genre === 'froid' || alerte?.genre === 'chaud' ? alerte.ton : 'ok'} style:left="{x(dehors)}%"></b>{/if}
      </div>
    </div>
    <table>
      <thead><tr><th>Zone</th><th title="Balles et lasers : part de dégâts en moins">Dégâts</th><th title="Étourdissement en moins">Étourd.</th><th>°C</th></tr></thead>
      <tbody>
        {#each bilan.zones as z (z.zone)}
          <tr>
            <th scope="row">{NOMS_ZONES[z.zone]}<small>{z.inconnue ? 'pièce inconnue' : !z.piece ? 'rien' : z.piece.piece === 'combinaison' ? 'combinaison' : z.piece.classe ? CLASSES[z.piece.classe] : 'légère'}</small></th>
            <td>{z.piece ? `−${pc(z.arret.physique)}` : z.inconnue ? '—' : '0 %'}</td>
            <td>{z.piece ? `−${pc(z.arret.etourdissement)}` : z.inconnue ? '—' : '0 %'}</td>
            <td class="plage">{z.plage ? `${nombre(z.plage.min)} / ${nombre(z.plage.max)}` : '—'}</td>
          </tr>
        {/each}
      </tbody>
    </table>
    {#if bilan.radiation}
      <p class="ligne"><span>Radiations</span><b>{nombre(bilan.radiation.capacite)} REM</b><small>évacue {nombre(bilan.radiation.dissipation)} REM/s</small></p>
    {:else}
      <p class="ligne"><span>Radiations</span><b class="attention">Pas complètement protégé</b></p>
    {/if}
  {:else if annoncee}
    <p class="doux">Lecture des fiches de ta tenue…</p>
  {:else}
    <p class="doux">Ta tenue s'affiche dès que le jeu l'annonce dans son journal, quand ton personnage apparaît.</p>
  {/if}
</Tuile>

<style>
  .doux { margin: 0; color: var(--c-texte-doux); font-size: var(--t-petit); }
  .temperature { display: grid; grid-template-columns: 1fr auto; align-items: baseline; gap: 10px var(--e-3); }
  .nom, .ligne span { color: var(--c-texte); }
  .valeur { font-stretch: var(--etroit); font-weight: 600; font-size: 1.625rem; line-height: 1; font-variant-numeric: tabular-nums; color: var(--c-texte-fort); white-space: nowrap; }
  .valeur small { font-size: 0.62em; font-weight: 500; color: var(--c-texte-doux); }
  .thermo { grid-column: 1 / -1; position: relative; height: 8px; margin-bottom: 4px; border-radius: 4px; background: rgba(255, 107, 107, 0.16); }
  .thermo i { position: absolute; top: 0; height: 100%; border-radius: 4px; }
  .thermo .large { background: color-mix(in srgb, var(--c-attention) 35%, transparent); }
  .thermo .sure { background: var(--c-ok); opacity: 0.75; }
  .thermo b { position: absolute; top: -4px; width: 3px; height: 16px; margin-left: -1.5px; border-radius: 2px; background: #fff; box-shadow: 0 0 0 2px rgba(6, 12, 24, 0.8); }
  .thermo b.danger { background: var(--c-danger); }
  .thermo b.attention { background: var(--c-attention); }
  table { width: 100%; border-collapse: collapse; font-variant-numeric: tabular-nums; }
  thead th { padding: 0 0 6px; font-size: var(--t-legende); font-weight: 500; color: var(--c-texte-discret); }
  th { text-align: left; font-weight: 500; color: var(--c-texte); }
  tbody th small { margin-left: 8px; color: var(--c-texte-discret); font-weight: 400; }
  td, thead th:not(:first-child) { text-align: right; }
  td { color: var(--c-texte-fort); font-weight: 600; }
  tbody tr > * { padding: 4px 0 4px 12px; border-top: 1px solid rgba(140, 185, 255, 0.1); white-space: nowrap; }
  tr > :first-child { padding-left: 0; }
  thead th { padding-left: 12px; }
  @container (max-width: 1000px) { tbody th small { display: none; } }
  .plage { font-weight: 500; color: var(--c-texte); }
  .ligne { display: flex; flex-wrap: wrap; align-items: baseline; gap: 2px 10px; margin: 0; }
  .ligne b { margin-left: auto; font-weight: 600; color: var(--c-texte-fort); font-variant-numeric: tabular-nums; }
  .ligne b.attention { color: var(--c-attention); }
  .ligne small { color: var(--c-texte-doux); }
</style>
