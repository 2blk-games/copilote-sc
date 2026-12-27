// Le nom d'un article acheté : le Game.log n'écrit que son code (« Drink_bottle_smoothie_01_a »).
// Les noms viennent du catalogue du patch, chargé la première fois qu'un achat s'affiche.
import { lisible } from './journal';

let noms = $state.raw<Map<string, string> | null>(null);
let chargement: Promise<void> | null = null;

function charger() {
  chargement ??= import('../../../donnees/patchs/5.0.0/catalogue.json')
    .then((m) => {
      const objets = (m.default as { objets: { classe: string; nom: string; nom_fr?: string | null }[] }).objets;
      noms = new Map(objets.map((o) => [o.classe.toLowerCase(), o.nom_fr || o.nom]));
    })
    .catch(() => { chargement = null; }); // le code lisible reste affiché, on réessaiera
}

/** À appeler dans un modèle ou un `$derived` : le code lisible d'abord, le vrai nom dès que le catalogue est là. */
export function nomArticle(code: string): string {
  if (!noms) charger();
  return noms?.get(code.toLowerCase()) ?? lisible(code);
}
