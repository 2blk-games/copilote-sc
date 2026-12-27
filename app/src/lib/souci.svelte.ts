// « Signaler un souci » (ADR 0042), côté effet : retenir le moment, puis réunir de quoi le raconter.
import { ETATS_LIENS } from './liens';
import { api } from './api';
import { boite, noter } from './boite-noire';
import { etat } from './etat.svelte';
import { MODULES } from './modules';
import { nav } from './navigation.svelte';
import { photographier } from './partage.svelte';
import { enMots } from './partage-reglages';
import { nomWindows, type ContexteSouci, type Matiere, type Moment } from './rapport';
import { nomVersion } from './version';
import { version } from './version.svelte';
import { direAuHud } from './voix-hud';

const CLE = 'copilote.soucis.v1';
const GARDES_MAX = 5;

function lire(): Moment[] {
  try {
    const l = JSON.parse(localStorage.getItem(CLE) ?? '[]');
    return Array.isArray(l) ? l.filter((m) => typeof m?.id === 'string' && typeof m.le === 'number' && typeof m.ecran === 'string' && Array.isArray(m.faits)).slice(0, GARDES_MAX) : [];
  } catch { return []; }
}

export const soucis = $state<{
  gardes: Moment[];
  /** Le moment que l'écran doit montrer : 'maintenant' ou l'id d'un moment gardé. */
  choisi: string;
  bulle: { genre: 'note'; id: string; le: number } | { genre: 'panne'; le: number } | null;
}>({ gardes: lire(), choisi: 'maintenant', bulle: null });

const SOUCI = 'Paramètres › souci';
function ecranOuvert(): string {
  const nom = MODULES.find((m) => m.id === nav.module)?.nom ?? nav.module;
  const vue = nav.vues[nav.module];
  return vue ? `${nom} › ${vue}` : nom;
}
/** Le dernier écran ouvert avant celui-ci : c'est de lui qu'on vient se plaindre. */
let dernierEcran = 'Tableau de bord';

export const maintenant = (): Moment => ({ id: 'maintenant', le: Date.now(), ecran: dernierEcran, faits: boite.extraire() });

function garder() {
  try { localStorage.setItem(CLE, JSON.stringify(soucis.gardes)); } catch { /* stockage plein : le moment vit le temps de la session */ }
}

/** La touche en jeu : retient les dernières minutes, sans rien ouvrir. */
export function noterSouci() {
  noter('souci', 'noté par le joueur');
  const m: Moment = { ...maintenant(), id: crypto.randomUUID() };
  soucis.gardes = [m, ...soucis.gardes].slice(0, GARDES_MAX);
  garder();
  soucis.bulle = { genre: 'note', id: m.id, le: m.le };
  direAuHud('souci');
}

export function oublierSouci(id: string) {
  soucis.gardes = soucis.gardes.filter((m) => m.id !== id);
  if (soucis.choisi === id) soucis.choisi = 'maintenant';
  if (soucis.bulle?.genre === 'note' && soucis.bulle.id === id) soucis.bulle = null;
  garder();
}

export const oublierPanne = () => void api.souciOublierPanne().catch((e) => console.error('panne', e));

export function fermerBulle() {
  if (soucis.bulle?.genre === 'panne') oublierPanne();
  soucis.bulle = null;
}

/** À appeler une fois, dans la fenêtre principale. */
export async function suivreSoucis() {
  $effect.root(() => {
    $effect(() => {
      const e = ecranOuvert();
      if (e === SOUCI) return;
      dernierEcran = e;
      noter('ecran', e);
    });
    $effect(() => noter('lien', `télémétrie ${ETATS_LIENS.telemetrie[etat.connexions.telemetrie]}`));
    $effect(() => noter('lien', `Game.log ${etat.connexions.gamelog === 'lecture' ? 'lu' : 'introuvable'}`));
  });
  const { panne } = await api.souciContexte();
  if (panne && !soucis.bulle) soucis.bulle = { genre: 'panne', le: panne.le };
}

type AgentWindows = { platform: string; getHighEntropyValues: (q: string[]) => Promise<{ platformVersion?: string }> };
async function systeme(): Promise<string> {
  const a = (navigator as Navigator & { userAgentData?: AgentWindows }).userAgentData;
  return a ? nomWindows(a.platform, (await a.getHighEntropyValues(['platformVersion'])).platformVersion ?? '') : '';
}

export type Fond = Omit<Matiere, 'recit' | 'moment' | 'prepareLe'>;
/** Tout ce qui ne dépend pas du récit. Une lecture qui échoue laisse son bloc vide : le rapport doit toujours sortir. */
export async function reunir(): Promise<Fond> {
  const [contexte, materiel, photo, os] = await Promise.all([
    api.souciContexte().catch((e): ContexteSouci | null => { console.error('contexte du souci', e); return null; }),
    api.lireGraphismes().then((g) => g.materiel, () => null),
    photographier().catch(() => null),
    systeme().catch(() => ''),
  ]);
  const c = version.construction;
  return {
    version: [nomVersion(version.numero), c.commit && `commit ${c.commit}`].filter(Boolean).join(', '),
    systeme: os,
    fenetre: `${innerWidth} × ${innerHeight}, échelle ${Math.round(devicePixelRatio * 100)} %`,
    liens: [
      ['Télémétrie', ETATS_LIENS.telemetrie[etat.connexions.telemetrie]],
      ['Game.log', etat.connexions.gamelog === 'lecture' ? 'lu' : 'introuvable'],
      ...(etat.mode === 'demo' ? [['Mode', 'démo'] as [string, string]] : []),
    ],
    contexte, materiel,
    reglages: photo ? enMots(photo) : [],
  };
}
