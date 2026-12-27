<script lang="ts">
  // L'objet d'un plan en hologramme. Le modèle vient du jeu du joueur, sur son PC, par le même chemin
  // que les vaisseaux (ADR 0009) ; il n'est généré que sur un clic, puis gardé pour les fois suivantes.
  import { api, type IndexHologrammes } from '../lib/api';
  import { emprunter, RENDU, type Hologramme } from '../lib/hologramme';

  let { classe, nom }: { classe: string; nom: string } = $props();

  let index = $state<IndexHologrammes | null>(null);
  let toile = $state<HTMLElement | null>(null);
  let message = $state('');
  let demande = $state(false);
  let pret = $state(false);
  // En état : le chargement attend que la toile et son rendu existent.
  let rendu = $state.raw<Hologramme | null>(null);
  let charge: string | null = null;

  const entree = $derived(index?.vaisseaux[classe.toLowerCase()] ?? null);
  /** Un modèle d'avant les vraies couleurs (ADR 0029) reste affiché pendant que l'app le refait. */
  const aJour = $derived(!!entree?.fichier && (entree.rendu ?? 1) >= RENDU);
  $effect(() => {
    if (!entree?.fichier || aJour || entree.echec || entree.en_cours || demande) return;
    demande = true;
    api.genererHologramme(classe, nom).catch(() => (demande = false));
  });
  const lireIndex = () => api.hologrammesIndex().then((i) => (index = i)).catch(() => (index = null));

  // Autre objet : on repart de zéro.
  $effect(() => { void classe; message = ''; demande = false; pret = false; lireIndex(); });
  // Génération en cours : on relit l'index jusqu'au modèle ou à l'échec.
  $effect(() => {
    if (aJour || entree?.echec || !(demande || entree?.en_cours)) return;
    const minuteur = setInterval(lireIndex, 2000);
    return () => clearInterval(minuteur);
  });

  $effect(() => {
    if (!toile) return;
    try {
      const pret3d = emprunter('objet', toile);
      pret3d.rendu.rotation(0.35);
      rendu = pret3d.rendu;
      return () => { pret3d.rendre(); rendu = null; charge = null; };
    } catch (e) {
      message = `Affichage 3D indisponible : ${e}`;
    }
  });
  $effect(() => {
    const fichier = entree?.fichier;
    const cle = `${fichier}#${entree?.rendu ?? 1}`;
    const r = rendu;
    if (!r || !fichier || cle === charge) return;
    charge = cle;
    r.charger(cle, () => api.hologramme(fichier), { aretes: 38 })
      .then((fait) => { if (fait) { pret = true; message = ''; } })
      .catch((e) => (message = `Modèle illisible : ${e}`));
  });

  async function generer() {
    message = '';
    demande = true;
    try {
      await api.genererHologramme(classe, nom);
      await lireIndex();
    } catch (e) {
      demande = false;
      message = String(e);
    }
  }
  const enCours = $derived(!entree?.fichier && !entree?.echec && (demande || !!entree?.en_cours));
</script>

<div class="apercu">
  {#if entree?.fichier}
    <div bind:this={toile} class={{ toile: true, pret }} role="img" aria-label="Modèle 3D : {nom}"></div>
    {#if !pret && !message}<p class="c-legende centre">Chargement du modèle…</p>{/if}
  {:else}
    <div class="attente">
      <svg viewBox="0 0 64 64" aria-hidden="true"><path d="M32 6 54 18v28L32 58 10 46V18zM10 18l22 12 22-12M32 30v28" /></svg>
      {#if enCours}
        <p role="status">Je sors le modèle de ton jeu…</p>
        <p class="c-legende">Une dizaine de secondes la première fois, immédiat ensuite.</p>
      {:else if entree?.echec}
        <p>Le jeu n'a pas donné de modèle 3D pour cet objet.</p>
      {:else}
        <button type="button" onclick={generer}>Voir en 3D</button>
        <p class="c-legende">Le modèle est tiré de ton jeu et reste sur ton PC.</p>
      {/if}
    </div>
  {/if}
  {#if message}<p class="c-legende centre erreur" role="alert">{message}</p>{/if}
</div>

<style>
  .apercu { position: relative; height: 250px; border-radius: var(--r-moyen); overflow: hidden;
    background: radial-gradient(ellipse 70% 60% at 50% 55%, rgba(var(--rvb-accent), 0.11), transparent 72%), var(--c-creux); }
  .toile { width: 100%; height: 100%; opacity: 0; transition: opacity 400ms; }
  .toile.pret { opacity: 1; }
  .attente { height: 100%; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: var(--e-2); padding: var(--e-4); text-align: center; }
  .attente svg { width: 54px; height: 54px; fill: none; stroke: var(--c-trait-fort); stroke-width: 1.5; stroke-linejoin: round; margin-bottom: var(--e-1); }
  .attente p { margin: 0; }
  .centre { position: absolute; left: 0; right: 0; bottom: 10px; margin: 0; text-align: center; padding: 0 var(--e-4); }
  .erreur { color: var(--c-attention-texte); }
</style>
