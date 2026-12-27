import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import equipement from '../../donnees/patchs/5.0.0/equipement.json';
import { accentVoulu, enRvb, GLACIER, marqueDe, MARQUES, variables } from '../src/lib/couleurs';

const lineaire = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
const luminance = (hex: string) => { const [r, v, b] = lineaire(hex); return 0.2126 * r + 0.7152 * v + 0.0722 * b; };
const contraste = (a: string, b: string) => { const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
/** Coordonnées OKLab : la distance y suit ce que l'œil distingue. */
function oklab(hex: string) {
  const [r, v, b] = lineaire(hex);
  const [l, m, s] = [0.4122214708 * r + 0.5363325363 * v + 0.0514459929 * b, 0.2119034982 * r + 0.6806995451 * v + 0.1073969566 * b, 0.0883024619 * r + 0.2817188376 * v + 0.6299787005 * b].map(Math.cbrt);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
const distance = (a: string, b: string) => Math.hypot(...oklab(a).map((x, i) => x - oklab(b)[i]));

describe('couleur selon la marque', () => {
  it('reconnaît chaque vaisseau du jeu', () => {
    const sans = equipement.vaisseaux.filter((v) => !marqueDe(v.id)).map((v) => v.id);
    expect(sans).toEqual([]);
    expect(marqueDe('DRAK_Cutlass_Black')).toBe('DRAK');
    expect(marqueDe('XIAN_Nox')).toBe('XNAA');
  });
  it('reste en glacier à pied, sans marque connue, ou d\'origine', () => {
    for (const c of [null, undefined, '', 'NOUVEAU_Truc', 'constructor']) expect(accentVoulu('vaisseau', c)).toBeNull();
    expect(accentVoulu('glacier', 'DRAK_Clipper')).toBeNull();
    expect(accentVoulu('ABIME', 'DRAK_Clipper')).toBeNull();
    expect(accentVoulu('RSI', 'DRAK_Clipper')).toBe('RSI');
  });
  it('se lit sur le verre et sous un texte sombre', () => {
    for (const { nom, teinte } of Object.values(MARQUES)) {
      expect(contraste(teinte, '#15233f'), nom).toBeGreaterThan(4.5);
      expect(contraste(teinte, '#04121e'), nom).toBeGreaterThan(4.5);
    }
  });
  it('ne se confond pas avec le vert, l\'ambre et le rouge des états', () => {
    for (const { nom, teinte } of Object.values(MARQUES)) for (const etat of ['#6fe3b0', '#ffc35a', '#ff6b84']) expect(distance(teinte, etat), `${nom} ${etat}`).toBeGreaterThan(0.1);
  });
  it('le glacier de tokens.css est celui du code', () => {
    const jetons = readFileSync(new URL('../../packages/ui/src/styles/tokens.css', import.meta.url), 'utf8');
    expect(jetons).toContain(`--rvb-accent: ${enRvb(GLACIER)};`);
    for (const nom of Object.keys(variables(GLACIER))) expect(jetons).toContain(`${nom}:`);
  });
  it('aucun écran n\'écrit l\'accent en dur : il ne suivrait pas', () => {
    const fautifs: string[] = [];
    for (const base of ['../src/', '../../packages/ui/src/']) {
      const racine = new URL(base, import.meta.url);
      for (const f of readdirSync(racine, { recursive: true, encoding: 'utf8' })) {
        if (!/\.(svelte|css)$/.test(f) || f.endsWith('tokens.css')) continue;
        if (/127,\s*208,\s*255|#7fd0ff/i.test(readFileSync(new URL(f.replaceAll('\\', '/'), racine), 'utf8'))) fautifs.push(f);
      }
    }
    // À la place : var(--c-accent), ou rgba(var(--rvb-accent), 0.2) pour une transparence.
    expect(fautifs).toEqual([]);
  });
});
