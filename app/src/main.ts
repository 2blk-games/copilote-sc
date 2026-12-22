// Bricolage Grotesque variable, avec ses axes de largeur et de graisse (les titres sont en largeur 75 %).
import '@fontsource-variable/bricolage-grotesque/standard.css';
import '@copilote/ui/tokens.css';
import '@copilote/ui/base.css';
import { mount } from 'svelte';
import App from './App.svelte';

mount(App, { target: document.getElementById('app')! });
