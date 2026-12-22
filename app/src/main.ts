// Archivo variable, avec ses axes de largeur et de graisse (texte en largeur 94 %, chiffres et titres plus étroits).
import '@fontsource-variable/archivo/wdth.css';
import '@copilote/ui/tokens.css';
import '@copilote/ui/base.css';
import { mount } from 'svelte';
import App from './App.svelte';
import { suivreEchelle } from './lib/echelle';

// avant le montage : les dessins 3D lisent l'échelle dès leur première image
suivreEchelle();
mount(App, { target: document.getElementById('app')! });
