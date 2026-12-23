// Une fiche demandée d'un autre écran (recherche rapide) : la Carte, Plans et Commandes la prennent en
// s'ouvrant, ou tout de suite s'ils sont déjà à l'écran. L'Encyclopédie a sa propre porte (`ouvrirFiche`).
let attente = $state.raw<{ module: string; fiche: string } | null>(null);

export function demanderFiche(module: string, fiche: string) {
  attente = { module, fiche };
}

/** La fiche demandée à ce module, une seule fois. À lire dans un `$effect`. */
export function prendreFiche(module: string): string | null {
  if (attente?.module !== module) return null;
  const { fiche } = attente;
  attente = null;
  return fiche;
}
