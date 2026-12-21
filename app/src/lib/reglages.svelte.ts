// Préférences d'affichage propres à ce PC (panneaux masqués, onglet automatique, voix),
// gardées dans le stockage local de la vue web. Les réglages du moteur sont dans config.json.

const CLE = 'copilote.reglages.v1';

export interface Reglages {
  ongletAuto: boolean;
  /** Panneaux masqués, par écran. */
  masques: Record<string, string[]>;
  voix: boolean;
  /** Alertes vocales coupées une à une. */
  voixCoupees: string[];
  volume: number;
}

const DEFAUT: Reglages = { ongletAuto: true, masques: {}, voix: false, voixCoupees: [], volume: 1 };

function lire(): Reglages {
  try {
    return { ...DEFAUT, ...JSON.parse(localStorage.getItem(CLE) ?? '{}') };
  } catch {
    return { ...DEFAUT };
  }
}

export const reglages: Reglages = $state(lire());

export function enregistrer() {
  localStorage.setItem(CLE, JSON.stringify(reglages));
}

// Une autre fenêtre de l'app a changé un réglage : on le reprend.
window.addEventListener('storage', (e) => {
  if (e.key === CLE) Object.assign(reglages, lire());
});

export function estMasque(ecran: string, panneau: string) {
  return reglages.masques[ecran]?.includes(panneau) ?? false;
}

export function basculerMasque(ecran: string, panneau: string) {
  const liste = reglages.masques[ecran] ?? [];
  reglages.masques[ecran] = liste.includes(panneau) ? liste.filter((p) => p !== panneau) : [...liste, panneau];
  enregistrer();
}
