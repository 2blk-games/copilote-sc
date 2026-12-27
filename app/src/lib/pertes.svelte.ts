// Les dernières minutes gardées par le moteur (ADR 0041) : la liste, celle qui vient d'arriver, celle à ouvrir.
import type { Resume } from '@copilote/pertes';
import type { Gardee } from '@copilote/graphismes';
import { api } from './api';
import { aller, nav } from './navigation.svelte';
import { ecouter } from './pont';

export const pertes = $state<{ liste: Gardee<Resume>[] | null; neuve: number | null; choisie: number | null }>({ liste: null, neuve: null, choisie: null });

export async function relirePertes() {
  pertes.liste = (await api.lirePertes()).sort((a, b) => b.tsMs - a.tsMs);
}

/** Le film gardé autour de cet instant : la mort notée ailleurs dans l'app a la même heure, à peu près. */
export const perteVers = (ms: number, tolerance = 120_000) =>
  (pertes.liste ?? []).filter((p) => Math.abs(p.tsMs - ms) <= tolerance).sort((a, b) => Math.abs(a.tsMs - ms) - Math.abs(b.tsMs - ms))[0] ?? null;

export function ouvrirPerte(tsMs: number) {
  pertes.choisie = tsMs;
  pertes.neuve = null;
  aller('pertes');
}

/** À lancer une fois, dans la fenêtre principale. */
export const ecouterPertes = () =>
  ecouter<{ tsMs: number }>('perte-gardee', ({ tsMs }) => {
    relirePertes().catch(() => {});
    // Une mort suit souvent la perte du vaisseau : le film est refait, sous la même clé. L'écran déjà ouvert le montre seul.
    if (nav.module !== 'session' || nav.vues.session !== 'pertes') pertes.neuve = tsMs;
  });
