// Le panneau du Copilote sur un téléphone (ADR 0020). Le PC sert cette page ; elle ne parle qu'à lui.
import '@fontsource-variable/archivo/wdth.css';
import '@copilote/ui/tokens.css';
import '@copilote/ui/base.css';
import './telephone.css';
import { mount } from 'svelte';
import { brancherPont } from '../lib/pont';
import { pontTelephone } from './liaison.svelte';
import Telephone from './Telephone.svelte';

brancherPont(pontTelephone);
mount(Telephone, { target: document.getElementById('app')! });
