// Mise à l'échelle : l'interface est dessinée pour une fenêtre de 1600 × 900. Elle grandit avec elle
// (2560 × 1440 : × 1,6) et rétrécit un peu dans une fenêtre plus petite (1280 × 720 : × 0,8), pour que
// l'écran entier reste visible. Sous le plancher, le texte ne serait plus lisible : l'écran se replie et défile.
export const LARGEUR_DESSIN = 1600;
export const HAUTEUR_DESSIN = 900;
export const ECHELLE_MIN = 0.8;
const ECHELLE_MAX = 2.5;

/** Le facteur d'échelle pour une fenêtre donnée : le plus grand qui garde tout le dessin visible.
 *  `mini` : 1 pour un panneau détaché, qui n'a pas à montrer un écran entier. */
export function echellePour(largeur: number, hauteur: number, mini = ECHELLE_MIN): number {
  const z = Math.min(largeur / LARGEUR_DESSIN, hauteur / HAUTEUR_DESSIN);
  return Number.isFinite(z) && z > 0 ? Math.min(ECHELLE_MAX, Math.max(mini, z)) : 1;
}

let actuelle = 1;
/** L'échelle appliquée en ce moment (1 tant que `suivreEchelle` n'a pas tourné). Les dessins 3D la lisent pour rester nets. */
export const echelleActuelle = () => actuelle;

/** Applique l'échelle à la racine et la tient à jour quand la fenêtre change de taille. */
export function suivreEchelle(mini = ECHELLE_MIN) {
  const appliquer = () => {
    actuelle = echellePour(window.innerWidth, window.innerHeight, mini);
    const racine = document.documentElement.style;
    racine.zoom = actuelle.toFixed(3);
    racine.setProperty('--echelle', actuelle.toFixed(3));
    // un centième de la hauteur visible, dans l'unité mise à l'échelle (remplace `vh`, qui ignore le zoom)
    racine.setProperty('--vh', `${(window.innerHeight / actuelle / 100).toFixed(3)}px`);
  };
  appliquer();
  window.addEventListener('resize', appliquer);
}
