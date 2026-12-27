<script lang="ts">
  // Paramètres › Un souci (ADR 0039) : raconter, voir exactement ce que le rapport contient, puis l'enregistrer.
  // Rien ne part d'ici : un fichier, le presse-papiers, ou la page de GitHub ouverte dans le navigateur.
  import { onMount } from 'svelte';
  import { openUrl } from '@tauri-apps/plugin-opener';
  import { api } from '../lib/api';
  import { nomRaccourci, toucheRaccourci } from '../lib/raccourcis';
  import { adresseSignalement, PARTIES, rediger, type Partie } from '../lib/rapport';
  import { reglages } from '../lib/reglages.svelte';
  import { maintenant, oublierPanne, oublierSouci, reunir, soucis, type Fond } from '../lib/souci.svelte';

  const present = maintenant();
  let recit = $state('');
  let parties = $state<Partie[]>(PARTIES.map((p) => p.id));
  let fond = $state.raw<Fond | null>(null);
  let texte = $state('');
  let mot = $state<{ ton: 'ok' | 'danger'; texte: string } | null>(null);
  let encours = $state(false);

  onMount(async () => { fond = await reunir(); });

  const moment = $derived(soucis.gardes.find((m) => m.id === soucis.choisi) ?? present);
  const brut = $derived(fond && rediger({ ...fond, recit, moment, prepareLe: present.le }, parties));

  // L'aperçu est le texte nettoyé par le moteur, celui qui sera écrit, jamais le brouillon.
  let tour = 0;
  $effect(() => {
    if (!brut) return;
    const moi = ++tour, b = brut;
    const t = setTimeout(() => {
      api.souciNettoyer(b).then(
        (net) => { if (moi === tour) { texte = net; } },
        (e) => { if (moi === tour) { texte = ''; mot = { ton: 'danger', texte: `Le rapport n'a pas pu être préparé : ${e}` }; } },
      );
    }, texte ? 250 : 0);
    return () => clearTimeout(t);
  });

  const touche = $derived(reglages.auto.raccourcis ? toucheRaccourci('souci', reglages.raccourcis) : '');
  const quand = (t: number) => new Date(t).toLocaleString('fr-FR', { weekday: 'long', hour: '2-digit', minute: '2-digit' });
  const basculer = (p: Partie, oui: boolean) => (parties = PARTIES.map((x) => x.id).filter((x) => (x === p ? oui : parties.includes(x))));

  async function faire(geste: () => Promise<string | null>) {
    encours = true;
    mot = null;
    try {
      const dit = await geste();
      if (dit) mot = { ton: 'ok', texte: dit };
    } catch (e) {
      mot = { ton: 'danger', texte: String(e) };
    } finally { encours = false; }
  }
  const enregistrer = () => faire(async () => { const f = await api.souciEnregistrer(brut!); if (f) oublierPanne(); return f && `Rapport enregistré : ${f}`; });
  const copier = () => faire(async () => { await api.souciCopier(brut!); oublierPanne(); return 'Rapport copié.'; });
  const github = () => faire(async () => { await openUrl(adresseSignalement(fond!.version, await api.souciNettoyer(recit))); return null; });
</script>

<div class="colonnes">
  <div>
    <section>
      <h2><label for="recit">Que s'est-il passé ?</label></h2>
      <textarea id="recit" rows="6" maxlength="4000" bind:value={recit} placeholder="Ce que tu faisais, ce que tu attendais, ce que tu as vu à la place."></textarea>
      {#if soucis.gardes.length}
        <div class="moment">
          <label>Quand
            <select bind:value={soucis.choisi}>
              <option value="maintenant">À l'instant</option>
              {#each soucis.gardes as m (m.id)}<option value={m.id}>{quand(m.le)}, {m.ecran}</option>{/each}
            </select>
          </label>
          {#if moment !== present}<button type="button" class="lien" onclick={() => oublierSouci(moment.id)}>Oublier ce moment</button>{/if}
        </div>
      {/if}
      {#if touche}<p class="doux">En jeu, {nomRaccourci(touche)} garde les dernières minutes sans quitter la partie. Tu les retrouves ici.</p>{/if}
    </section>
    <section>
      <h2>Ce que tu joins</h2>
      {#each PARTIES as p (p.id)}
        <label class="case">
          <input type="checkbox" checked={parties.includes(p.id)} onchange={(e) => basculer(p.id, e.currentTarget.checked)} />
          <span><b>{p.nom}</b><small>{p.aide}</small></span>
        </label>
      {/each}
      <p class="doux">Jamais dedans : les relevés de la télémétrie, ton solde, ta position, tes mots de passe et tes clés. Ton pseudo et le nom de ta session Windows sont retirés. Relis quand même : un nom que tu écris toi-même peut rester.</p>
    </section>
  </div>
  <section class="apercu">
    <h2>Le rapport, tel qu'il sera écrit</h2>
    <!-- svelte-ignore a11y_no_noninteractive_tabindex (un bloc qui défile doit se parcourir au clavier) -->
    <pre tabindex="0" aria-label="Contenu du rapport">{texte || 'Préparation…'}</pre>
    <div class="gestes">
      <button type="button" class="principal" disabled={!texte || encours} onclick={enregistrer}>Enregistrer le rapport</button>
      <button type="button" disabled={!texte || encours} onclick={copier}>Copier</button>
      <button type="button" disabled={!fond || encours} onclick={github}>Ouvrir GitHub</button>
    </div>
    {#if mot}<p class="mot c-ton-{mot.ton}" role={mot.ton === 'danger' ? 'alert' : 'status'}>{mot.texte}</p>{/if}
    <p class="doux">Rien ne part tout seul. Donne le fichier à qui tu veux, ou glisse-le dans la page GitHub : elle s'ouvre avec ton récit, demande un compte, et ce que tu y publies est visible de tous.</p>
  </section>
</div>

<style>
  .colonnes { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(480px, 100%), 1fr)); gap: 0 var(--e-4); align-items: start; }
  .colonnes > * { min-width: 0; }
  section { background: var(--plaque); box-shadow: var(--ombre-plaque); border-radius: var(--r-grand); padding: var(--e-4) var(--e-5); margin-bottom: var(--e-4); }
  h2 { font-size: var(--t-fort); margin: 0 0 var(--e-3); }
  textarea { display: block; width: 100%; box-sizing: border-box; resize: vertical; min-height: 130px; font: inherit; line-height: 1.5; }
  .moment { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--e-3); margin-top: var(--e-3); }
  .moment label { display: flex; align-items: center; gap: var(--e-3); min-width: 0; }
  .moment select { min-width: 0; max-width: 100%; }
  .doux { margin: var(--e-3) 0 0; color: var(--c-texte-doux); }
  .case { display: flex; align-items: center; gap: var(--e-3); min-height: var(--cible, 44px); padding: 6px 0; cursor: pointer; }
  .case input { flex: none; }
  .case span { display: flex; flex-direction: column; gap: 2px; }
  .case b { font-weight: 600; color: var(--c-texte-fort); }
  .case small { color: var(--c-texte-doux); font-size: var(--t-legende); line-height: 1.4; }
  pre { margin: 0; height: 430px; overflow: auto; padding: var(--e-3) var(--e-4); border-radius: var(--r-moyen); background: var(--c-voile); font: inherit; font-size: var(--t-legende); line-height: 1.55; font-variant-numeric: tabular-nums; white-space: pre-wrap; overflow-wrap: anywhere; user-select: text; }
  .gestes { display: flex; flex-wrap: wrap; gap: var(--e-3); margin-top: var(--e-4); }
  .mot { margin: var(--e-3) 0 0; overflow-wrap: anywhere; }
</style>
