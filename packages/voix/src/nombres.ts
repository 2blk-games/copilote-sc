// Les nombres écrits en toutes lettres : toutes les voix les lisent alors de la même façon.
const UNITES = ['zéro', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix', 'onze', 'douze', 'treize', 'quatorze', 'quinze', 'seize', 'dix-sept', 'dix-huit', 'dix-neuf'];
const DIZAINES = ['', '', 'vingt', 'trente', 'quarante', 'cinquante', 'soixante', 'soixante', 'quatre-vingt', 'quatre-vingt'];

function sousCent(n: number): string {
  if (n < 20) return UNITES[n];
  const d = Math.floor(n / 10), base = DIZAINES[d], reste = d === 7 || d === 9 ? n - (d - 1) * 10 : n % 10;
  if (reste === 0) return d === 8 ? 'quatre-vingts' : base;
  return `${base}${(reste === 1 || reste === 11) && d < 8 ? ' et ' : '-'}${UNITES[reste]}`;
}

function sousMille(n: number, final: boolean): string {
  const c = Math.floor(n / 100), r = n % 100;
  if (!c) return final ? sousCent(r) : sousCent(r).replace(/vingts$/, 'vingt');
  const cent = `${c > 1 ? `${UNITES[c]} ` : ''}cent${c > 1 && !r && final ? 's' : ''}`;
  return r ? `${cent} ${final ? sousCent(r) : sousCent(r).replace(/vingts$/, 'vingt')}` : cent;
}

/** 45300 → « quarante-cinq mille trois cents ». Un nombre à virgule est arrondi. */
export function enLettres(x: number): string {
  let n = Math.round(Math.abs(x));
  if (!Number.isFinite(n)) return '';
  if (n === 0) return 'zéro';
  const parts: string[] = [];
  for (const [valeur, nom] of [[1e9, 'milliard'], [1e6, 'million']] as const) {
    const k = Math.floor(n / valeur);
    if (k) parts.push(`${sousMille(k % 1000, true)} ${nom}${k > 1 ? 's' : ''}`);
    n %= valeur;
  }
  const mille = Math.floor(n / 1000);
  if (mille) parts.push(mille === 1 ? 'mille' : `${sousMille(mille, false)} mille`);
  if (n % 1000) parts.push(sousMille(n % 1000, true));
  return `${x < 0 ? 'moins ' : ''}${parts.join(' ')}`;
}

const feminin = (texte: string) => texte.replace(/\bun$/, 'une');

/** Trois chiffres qui comptent suffisent à l'oreille : 1 234 567 se dit « un million deux cent trente mille ». */
export function montant(x: number): string {
  const n = Math.round(Math.abs(x));
  if (n < 1000) return enLettres(n);
  const pas = 10 ** (Math.floor(Math.log10(n)) - 2);
  return enLettres(Math.round(n / pas) * pas);
}

/** 12400 → « douze kilomètres » ; à l'oreille, deux chiffres suffisent. */
export function distanceDite(metres: number): string {
  const m = Math.max(0, metres), km = m >= 950, brut = km ? m / 1000 : m;
  const pas = brut < 100 ? (km ? 1 : 10) : 10 ** (Math.floor(Math.log10(brut)) - 1);
  const n = Math.max(1, Math.round(brut / pas)) * pas, mots = enLettres(n);
  return `${mots} ${/(million|milliard)s?$/.test(mots) ? 'de ' : ''}${km ? 'kilomètre' : 'mètre'}${n > 1 ? 's' : ''}`;
}

export const pourCent = (part: number) => `${enLettres(Math.round(part * 100))} pour cent`;

/** 95 → « une minute trente-cinq » ; 3700 → « une heure et une minute ». */
export function duree(secondes: number): string {
  const s = Math.max(0, Math.round(secondes));
  if (s < 60) return `${feminin(enLettres(s))} seconde${s > 1 ? 's' : ''}`;
  if (s < 3600) {
    const m = Math.floor(s / 60), r = s % 60;
    return `${feminin(enLettres(m))} minute${m > 1 ? 's' : ''}${r && m < 5 ? ` ${enLettres(r)}` : ''}`;
  }
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  return `${feminin(enLettres(h))} heure${h > 1 ? 's' : ''}${m ? ` et ${feminin(enLettres(m))} minute${m > 1 ? 's' : ''}` : ''}`;
}

/** L'heure qu'il est, comme on la dit : « dix-huit heures cinq ». */
export function heure(d: Date): string {
  const h = d.getHours(), m = d.getMinutes();
  const nom = h === 0 ? 'minuit' : h === 12 ? 'midi' : `${feminin(enLettres(h))} heure${h > 1 ? 's' : ''}`;
  return m ? `${nom} ${feminin(enLettres(m))}` : nom;
}
