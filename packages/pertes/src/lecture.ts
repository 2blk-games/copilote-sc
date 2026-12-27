// Ce qui s'est passé, lu dans les relevés. Chaque phrase dit un fait mesuré ; la conclusion ne dit que
// ce qui a précédé la perte, jamais qui a tiré ni avec quoi : la télémétrie ne le donne pas.
import { nomsFaces, plages, type Film, type Point } from './film';

export interface Fait {
  /** L'instant à montrer (ms depuis la perte). */
  t: number;
  texte: string;
  ton: 'danger' | 'attention' | 'info';
}
export interface Lecture {
  /** Une phrase : ce qui a précédé la perte. Null quand rien de net ne ressort. */
  conclusion: string | null;
  faits: Fait[];
}

/** Une baisse plus petite que cela est du bruit de mesure ou d'arrondi. */
const BAISSE = 0.03;
/** Bouclier tenu pour tombé. */
const TOMBE = 0.02;

const pct = (x: number) => `${Math.round(x * 100)} %`;
const s = (ms: number) => { const n = Math.max(1, Math.round(ms / 1000)); return `${n} seconde${n > 1 ? 's' : ''}`; };
const moyenne = (l: number[]) => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : null);
const somme = (l?: number[]) => l?.reduce((a, b) => a + b, 0);

export function lire(film: Film): Lecture {
  const points = film.points;
  const faits: Fait[] = [];
  const aux = points.filter((p) => p.coque !== undefined && p.t <= 0);
  const perte = film.marques[0]?.t ?? 0;

  // --- aux commandes
  let coup: Point | null = null;
  for (let i = 1; i < aux.length && !coup; i++) {
    const [a, b] = [aux[i - 1], aux[i]];
    if (b.t - a.t > 1500) continue;
    const boucliers = (somme(a.faces) ?? 0) - (somme(b.faces) ?? 0);
    // Couper les générateurs vide aussi les boucliers : ce n'est pas un coup reçu.
    if ((boucliers >= BAISSE && b.boucliersAllumes !== false) || a.coque! - b.coque! >= BAISSE) coup = b;
  }
  const missiles = plages(aux, (p) => p.missile);
  const tombees: { nom: string; t: number }[] = [];
  let collision = false;
  let chute: { de: number; a: number; bas: number } | null = null;

  if (coup) {
    faits.push({ t: coup.t, texte: 'Premier coup reçu', ton: 'info' });
    if (coup.boucliersAllumes === false) faits.push({ t: coup.t, texte: 'Les boucliers étaient éteints', ton: 'danger' });
    if (coup.mode === 'nav') faits.push({ t: coup.t, texte: 'Tu étais en mode navigation', ton: 'attention' });

    // À la destruction, tous les boucliers passent à zéro avec la coque : ce n'est plus une cause.
    const detruit = aux.find((p) => p.coque! <= 0.001)?.t ?? Infinity;
    const n = Math.max(...aux.map((p) => p.faces?.length ?? 0));
    nomsFaces(n).forEach((nom, f) => {
      const i = aux.findIndex((p, k) => k > 0 && p.t >= coup!.t && (p.faces?.[f] ?? 1) <= TOMBE && (aux[k - 1].faces?.[f] ?? 0) > TOMBE);
      if (i < 0 || aux[i].t >= detruit) return;
      const remonte = aux.slice(i).some((p) => (p.faces?.[f] ?? 0) > 0.1);
      tombees.push({ nom, t: aux[i].t });
      faits.push({ t: aux[i].t, texte: `${nom} tombé${remonte ? ', puis remonté' : ', jamais remonté'}`, ton: remonte ? 'attention' : 'danger' });
    });

    const plein = Math.max(...aux.map((p) => p.coque!));
    const debut = aux.find((p) => p.t >= coup!.t && plein - p.coque! >= BAISSE);
    const bas = Math.min(...aux.map((p) => p.coque!));
    if (debut) {
      const fond = aux.find((p) => p.coque! <= bas + 0.001)!;
      chute = { de: debut.t, a: fond.t, bas };
      const i = aux.indexOf(debut);
      const avant = i > 0 && aux[i - 1].coque! - debut.coque! >= BAISSE ? aux[i - 1].coque! : plein;
      faits.push({ t: debut.t, texte: fond.t - debut.t < 1000 ? `Coque de ${pct(avant)} à ${pct(bas)} d'un coup` : `La coque commence à céder : de ${pct(avant)} à ${pct(bas)} en ${s(fond.t - debut.t)}`, ton: 'danger' });
      // D'un coup, à pleine vitesse, au ras du sol, sans missile ni échange de tirs avant.
      const choc = aux.findIndex((p, k) => k > 0 && aux[k - 1].coque! - p.coque! >= 0.5);
      const v = choc > 0 ? aux[choc - 1] : null;
      if (v && (v.vitesse ?? 0) > 30 && v.sol !== undefined && v.sol <= Math.max(60, v.vitesse!)) {
        collision = true;
        faits.push({ t: v.t, texte: `Tu volais à ${v.vitesse} m/s, à ${v.sol} m du sol`, ton: 'attention' });
      }
    }

    const boosts = aux.filter((p) => p.t >= coup!.t);
    if (!collision && boosts.length > 20 && boosts.every((p) => p.boost === false)) faits.push({ t: coup.t, texte: 'Pas de boost après le premier coup', ton: 'attention' });
    const vit = (de: number, a: number) => moyenne(aux.filter((p) => p.t >= de && p.t < a && p.vitesse !== undefined).map((p) => p.vitesse!));
    const [lent, avant] = [vit(perte - 10_000, perte), vit(-60_000, perte - 10_000)];
    if (!collision && lent !== null && avant !== null && avant > 50 && lent < avant / 2) {
      faits.push({ t: perte - 10_000, texte: `Tu avais ralenti : ${Math.round(lent)} m/s en moyenne à la fin, contre ${Math.round(avant)} avant`, ton: 'attention' });
    }
  }
  for (const m of missiles) {
    const avant = aux.filter((p) => p.t <= m.de && p.leurres !== undefined).at(-1)?.leurres;
    const apres = aux.filter((p) => p.t <= m.a + 1000 && p.leurres !== undefined).at(-1)?.leurres;
    const laches = avant !== undefined && apres !== undefined ? avant - apres : null;
    const leurres = laches === null ? '' : laches > 0 ? `, ${laches} leurre${laches > 1 ? 's' : ''} lâché${laches > 1 ? 's' : ''}` : avant === 0 ? ', plus de leurres à bord' : ', aucun leurre lâché';
    faits.push({ t: m.de, texte: `Alerte missile pendant ${s(m.a - m.de)}${leurres}`, ton: laches === 0 ? 'danger' : 'attention' });
  }

  // --- le corps
  const corps = points.filter((p) => p.sante !== undefined && p.t <= (film.marques.at(-1)?.t ?? 0));
  const mort = film.genre === 'mort';
  let blesse: Point | null = null;
  for (let i = 1; i < corps.length && !blesse; i++) if (corps[i - 1].sante! - corps[i].sante! >= BAISSE) blesse = corps[i - 1];
  const asphyxie = corps.find((p) => p.oxygene !== undefined && p.oxygene <= 0.05);
  const basse = corps.find((p) => p.oxygene !== undefined && p.oxygene <= 0.3);
  if (asphyxie) faits.push({ t: asphyxie.t, texte: 'Plus d\'oxygène', ton: 'danger' });
  else if (basse) faits.push({ t: basse.t, texte: `Oxygène descendu à ${pct(Math.min(...corps.map((p) => p.oxygene ?? 1)))}`, ton: 'attention' });
  if (blesse) {
    const fond = corps.reduce((a, b) => (b.sante! < a.sante! ? b : a));
    faits.push({ t: blesse.t, texte: fond.t - blesse.t < 1000 ? `Santé de ${pct(blesse.sante!)} à ${pct(fond.sante!)} d'un coup` : `Santé de ${pct(blesse.sante!)} à ${pct(fond.sante!)} en ${s(fond.t - blesse.t)}`, ton: 'danger' });
    if (blesse.exterieur !== undefined && (blesse.exterieur >= 60 || blesse.exterieur <= -60) && blesse.contexte !== 'pilote') faits.push({ t: blesse.t, texte: `Il faisait ${blesse.exterieur < 0 ? '−' : ''}${Math.abs(blesse.exterieur)} °C dehors`, ton: 'attention' });
  }
  for (const m of film.marques) if (m.genre !== 'gardee') faits.push({ t: m.t, texte: m.genre === 'mort' ? 'Mort' : m.genre === 'vaisseau' ? 'Coque à zéro' : 'Tu quittes les commandes', ton: 'danger' });

  faits.sort((a, b) => a.t - b.t);
  return { conclusion: film.genre === 'gardee' ? null : conclure(), faits };

  function conclure(): string | null {
    if (collision) return 'La coque a cédé d\'un coup, à pleine vitesse et près du sol : sans doute une collision.';
    if (chute) {
      const missile = missiles.find((m) => m.de <= chute!.a && m.a >= chute!.de - 4000);
      const face = tombees.filter((f) => f.t <= chute!.de + 500).at(-1);
      if (face) return `${face.nom} tombé, puis la coque a perdu ${pct(Math.max(0, (aux.find((p) => p.t >= coup!.t)?.coque ?? 1) - chute.bas))} en ${s(chute.a - chute.de)}${missile ? ', avec une alerte missile' : ''}.`;
      if (missile) return 'Une alerte missile était allumée quand la coque a cédé.';
      return `La coque a cédé en ${s(chute.a - chute.de)}.`;
    }
    if (mort && asphyxie) return 'Tu n\'avais plus d\'oxygène.';
    if (mort && blesse) {
      const fond = corps.reduce((a, b) => (b.sante! < a.sante! ? b : a));
      return fond.t - blesse.t < 1000 ? 'Ta santé est tombée d\'un coup.' : `Ta santé est tombée en ${s(fond.t - blesse.t)}.`;
    }
    return null;
  }
}
