// Mise à l'échelle : l'interface est dessinée pour une fenêtre de 1600 × 900 et grandit avec elle,
// pour rester lisible et pleine sur un grand écran (2560 × 1440 : × 1,6). Jamais plus petite que nature.
export const LARGEUR_DESSIN = 1600;
export const HAUTEUR_DESSIN = 900;
const ECHELLE_MAX = 2.5;

/** Le facteur d'agrandissement pour une fenêtre donnée : le plus grand qui garde tout le dessin visible. */
export function echellePour(largeur: number, hauteur: number): number {
  const z = Math.min(largeur / LARGEUR_DESSIN, hauteur / HAUTEUR_DESSIN);
  return Number.isFinite(z) ? Math.min(ECHELLE_MAX, Math.max(1, z)) : 1;
}

let actuelle = 1;
/** L'échelle appliquée en ce moment (1 tant que `suivreEchelle` n'a pas tourné). Les dessins 3D la lisent pour rester nets. */
export const echelleActuelle = () => actuelle;

/** Applique l'échelle à la racine et la tient à jour quand la fenêtre change de taille. */
export function suivreEchelle() {
  const appliquer = () => {
    actuelle = echellePour(window.innerWidth, window.innerHeight);
    const racine = document.documentElement.style;
    racine.zoom = actuelle.toFixed(3);
    racine.setProperty('--echelle', actuelle.toFixed(3));
    // un centième de la hauteur visible, dans l'unité mise à l'échelle (remplace `vh`, qui ignore le zoom)
    racine.setProperty('--vh', `${(window.innerHeight / actuelle / 100).toFixed(3)}px`);
  };
  appliquer();
  window.addEventListener('resize', appliquer);
}
