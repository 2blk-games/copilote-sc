// Archivo variable, avec ses axes de largeur et de graisse (texte en largeur 94 %, chiffres et titres plus étroits).
import '@fontsource-variable/archivo/wdth.css';
import '@copilote/ui/tokens.css';
import '@copilote/ui/base.css';
import { mount } from 'svelte';
import App from './App.svelte';
import { suivreEchelle } from './lib/echelle';
import { direTexteEntier } from './lib/texte-entier';

// Le HUD est une fenêtre transparente à taille fixe : ni fond, ni mise à l'échelle.
const hud = location.hash === '#/hud';
if (hud) document.documentElement.classList.add('fenetre-hud');
// avant le montage : les dessins 3D lisent l'échelle dès leur première image
// (un panneau détaché ne rétrécit pas : sa petite fenêtre n'a pas à montrer un écran entier)
else suivreEchelle(location.hash.startsWith('#/panneau-') ? 1 : undefined);
// un texte coupé par « … » se lit en entier au survol, dans toutes les fenêtres sauf le HUD (que la souris traverse)
if (!hud) direTexteEntier();
mount(App, { target: document.getElementById('app')! });
