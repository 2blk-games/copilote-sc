<script lang="ts">
  // Quel personnage l'hologramme montre : ceux que le joueur a enregistrés dans l'éditeur du jeu (ADR 0035).
  // Le choix compte tout de suite et reste d'un lancement à l'autre.
  import { api, type Personnages } from '../lib/api';

  /** Les modèles 3D ne se fabriquent pas seuls (Paramètres › Fonctions). */
  let { coupe = false }: { coupe?: boolean } = $props();
  let vue = $state.raw<Personnages | null>(null);
  let erreur = $state('');
  const lire = () => api.personnages().then((v) => (vue = v)).catch((e) => (erreur = String(e)));
  lire();

  async function regler(choix: string | null, visage: boolean) {
    try {
      await api.reglerPersonnage(choix, visage);
      erreur = '';
    } catch (e) {
      erreur = `Le choix n'a pas pu être gardé : ${e}`;
    }
    await lire();
  }
  const nom = (f: string) => f.replace(/\.chf$/i, '');
  const date = (s: number) => new Date(s * 1000).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
</script>

<section>
  <h2>Ton personnage</h2>
  {#if vue}
    {#if vue.liste.length}
      <label class="case">Personnage montré
        <select value={vue.choix ?? ''} onchange={(e) => regler(e.currentTarget.value || null, vue!.visageDecouvert)}>
          <option value="">Le dernier enregistré ({nom(vue.liste[0]!.fichier)})</option>
          {#each vue.liste as p (p.fichier)}<option value={p.fichier}>{nom(p.fichier)}, du {date(p.modifieLe)}</option>{/each}
          <option value="jeu">Celui du jeu, sans mon visage</option>
        </select>
      </label>
    {:else}
      <p>Aucun personnage enregistré : l'hologramme montre celui du jeu.</p>
    {/if}
    <label class="case"><input type="checkbox" checked={vue.visageDecouvert} onchange={(e) => regler(vue!.choix, e.currentTarget.checked)} /> Montrer mon visage même avec un casque</label>
  {/if}
  {#if erreur}<p class="c-ton-danger" role="alert">{erreur}</p>{/if}
  {#if coupe}
    <p class="doux">L'hologramme reste comme il est : « Fabriquer les modèles 3D » est coupé dans l'onglet Fonctions. Rallume-le pour qu'il suive ton choix.</p>
  {:else}
    <p class="doux">L'app lit les personnages que tu enregistres avec l'éditeur du jeu. Tu changes de tête ? Enregistre-la de nouveau dans l'éditeur : l'hologramme se refait en une à deux minutes.</p>
  {/if}
</section>

<style>
  h2 { font-size: var(--t-fort); margin: 0 0 var(--e-2); }
  section { background: var(--plaque); box-shadow: var(--ombre-plaque); border-radius: var(--r-grand); padding: var(--e-4) var(--e-5); margin-bottom: var(--e-4); }
  .doux { color: var(--c-texte-doux); }
  .case { display: flex; align-items: center; gap: var(--e-3); min-height: var(--cible, 44px); cursor: pointer; }
  select { min-width: 0; }
</style>
