// Alertes vocales en français (synthèse vocale de Windows, rien ne part sur Internet).
// Une alerte parle quand sa condition devient vraie, puis se tait au moins DELAI_MS.
// Seule la fenêtre principale parle (sinon chaque fenêtre détachée répéterait).
import { boucliersCoupes, type EtatDirect } from '@copilote/domaine';
import { etat } from './etat.svelte';
import { reglages } from './reglages.svelte';
import { alerteTenue } from './tenue.svelte';

export interface AlerteVocale {
  id: string;
  nom: string;
  phrase: string;
  condition: (e: EtatDirect) => boolean;
}

export const ALERTES: AlerteVocale[] = [
  { id: 'missile', nom: 'Missile en approche', phrase: 'Missile en approche', condition: (e) => e.alarmes?.misl === 'majeur' },
  { id: 'boucliers', nom: 'Boucliers tombés', phrase: 'Boucliers tombés', condition: (e) => (e.vaisseau?.boucliers?.niveau ?? 1) < 0.05 && !boucliersCoupes(e.vaisseau) },
  { id: 'coque', nom: 'Coque sous 25 %', phrase: 'Coque critique', condition: (e) => (e.vaisseau?.coque ?? 1) < 0.25 },
  { id: 'oxygene', nom: 'Oxygène sous 25 %', phrase: 'Oxygène bas', condition: (e) => (e.pied?.oxygene ?? 1) < 0.25 },
  { id: 'sante', nom: 'Santé sous 30 %', phrase: 'Santé basse', condition: (e) => (e.pied?.sante ?? 1) < 0.3 },
  // À pied, sur une mesure du jeu ; en route, une seule fois par destination, sur une estimation ou un relevé.
  { id: 'tenue', nom: 'Trop chaud, trop froid ou irradié pour ta tenue', phrase: 'Attention, ta tenue ne tient pas ici', condition: () => alerteTenue()?.origine === 'mesure' },
  { id: 'tenue_avant', nom: 'Destination trop hostile pour ta tenue', phrase: 'Ta tenue risque de ne pas suffire là-bas', condition: () => { const a = alerteTenue(); return !!a && a.origine !== 'mesure'; } },
  { id: 'hydrogene', nom: 'Hydrogène sous 15 %', phrase: 'Carburant bas', condition: (e) => (e.vol?.hydrogene ?? 1) < 0.15 },
];

const DELAI_MS = 20_000;

export function dire(phrase: string) {
  if (!('speechSynthesis' in window)) return;
  const u = new SpeechSynthesisUtterance(phrase);
  u.lang = 'fr-FR';
  u.volume = reglages.volume;
  const voix = speechSynthesis.getVoices().find((v) => v.lang.startsWith('fr'));
  if (voix) u.voice = voix;
  speechSynthesis.speak(u);
}

/** À appeler une fois, dans la fenêtre principale. */
export function ecouterAlertes() {
  const actives = new Set<string>();
  const derniere = new Map<string, number>();
  $effect.root(() => {
    $effect(() => {
      // Hors partie (menu, chargement), on ne dit rien.
      const enJeu = etat.contexte !== null && !etat.menuOuvert;
      for (const a of ALERTES) {
        const vrai = enJeu && a.condition(etat);
        if (vrai && !actives.has(a.id)) {
          actives.add(a.id);
          const t = Date.now();
          if (reglages.voix && !reglages.voixCoupees.includes(a.id) && t - (derniere.get(a.id) ?? 0) > DELAI_MS) {
            derniere.set(a.id, t);
            dire(a.phrase);
          }
        } else if (!vrai) {
          actives.delete(a.id);
        }
      }
    });
  });
}
