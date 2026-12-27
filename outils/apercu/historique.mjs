// Quatorze semaines de parties inventées pour l'écran Historique, et des dernières minutes pour l'écran Pertes.
// Les trois premières semaines n'ont ni solde ni pertes : le Copilote n'était pas encore là.
import { exemple } from '../../packages/pertes/src/exemple.ts';

const MIN = 60_000, H = 60 * MIN, J = 24 * H;
const NAVIRES = [['RSI_Hermes', 'RSI Hermes'], ['DRAK_Cutlass_Black', 'Drake Cutlass Black'], ['MISC_Prospector', 'MISC Prospector'], ['AEGS_Gladius', 'Aegis Gladius']];
const MISSIONS = [['Livraison : composants médicaux', 42_000], ['Cease and Desist (Bill Gallaway)', 96_500], ['Primes : petit gibier', 28_000]];

export function historique(maintenant) {
  const l = [];
  let solde = 210_000, graine = 7;
  const hasard = () => (graine = (graine * 16807) % 2147483647) / 2147483647;
  const minuit = new Date(maintenant).setHours(0, 0, 0, 0);
  for (let j = 98; j >= 1; j--) {
    if (hasard() > 0.34 || (j < 62 && j > 53)) continue;
    const suivi = j < 77;
    let t = minuit - j * J + 20 * H + Math.round(hasard() * 40) * MIN;
    const ev = (genre, donnees = {}) => l.push({ id: l.length + 1, ts_ms: t, source: 'gamelog', genre, donnees });
    ev('entree_univers');
    if (suivi) ev('solde', { aUEC: solde, ecart: null });
    const [classe, nom] = NAVIRES[Math.floor(hasard() ** 2 * 4)];
    for (let i = 0; i < 2 + Math.floor(hasard() * 5); i++) {
      t += 6 * MIN;
      const [titre, gain] = MISSIONS[Math.floor(hasard() * 3)], mission_id = `h${l.length}`;
      ev('contrat_accepte', { mission_id, titre });
      ev('quantum_route', { vaisseau: classe });
      t += 4 * MIN + Math.round(hasard() * 5) * MIN;
      if (suivi) ev('saut_quantique', { vaisseau: classe, destination: 'Everus Harbor', duree_s: 90 + Math.round(hasard() * 400) });
      ev('quantum_arrivee', { vaisseau: classe });
      t += 9 * MIN;
      if (suivi) ev('pilotage', { vaisseau: classe, nom, duree_s: 900 });
      ev('mission_terminee', { mission_id, issue: 'Complete' });
      if (suivi) { const e = Math.round(gain * (0.8 + hasard() * 0.5)); solde += e; ev('solde', { aUEC: solde, ecart: e }); }
      if (suivi && hasard() < 0.16) { t += MIN; ev('perte', { quoi: hasard() < 0.5 ? 'mort' : 'vaisseau', vaisseau: classe, nom, lieu: ['Stanton', 'Yela'] }); }
      if (suivi && hasard() < 0.2) { t += MIN; const e = -Math.round(60_000 + hasard() * 260_000); solde += e; ev('achat_boutique', { article: 'x' }); ev('solde', { aUEC: solde, ecart: e }); }
    }
    t += 3 * MIN;
    ev('vaisseau_quitte', { vaisseau: classe });
  }
  return l;
}

/** Trois minutes : un combat perdu et épinglé, une mort à pied sans plus d'air, une minute gardée à la main. */
export function pertes(maintenant) {
  const g = (tsMs, donnees) => ({ tsMs, genre: 'perte', versionJeu: '5.0.0', donnees });
  const pied = Array.from({ length: 261 }, (_, i) => { const x = i / 4 - 60; return { t: x * 1000, contexte: 'eva', oxygene: Math.max(0, Math.round((-x / 70 - 0.12) * 100) / 100), sante: x < -8 ? 1 : Math.max(0, Math.round((-x / 8) * 100) / 100), pouls: Math.round(150 + x), exterieur: -120 }; });
  const combat = exemple();
  return [
    g(maintenant - 25 * MIN, { ...combat, genre: 'mort', marques: [{ t: 0, genre: 'vaisseau' }, { t: 4000, genre: 'mort' }], note: 'Lâcher des leurres dès la première alerte', epingle: true }),
    g(maintenant - 26 * H, { genre: 'mort', vaisseau: null, nom: null, lieu: ['Stanton', 'Crusader', 'Yela'], marques: [{ t: 0, genre: 'mort' }], note: '', epingle: false, points: pied }),
    g(maintenant - 50 * H, { ...combat, genre: 'gardee', vaisseau: 'RSI_Hermes', nom: 'RSI Hermes', marques: [{ t: 0, genre: 'gardee' }], points: combat.points.filter((p) => p.t < -20_000).map((p) => ({ ...p, t: p.t + 20_000 })) }),
  ];
}
