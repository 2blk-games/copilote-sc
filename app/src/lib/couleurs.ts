// L'accent de l'interface selon la marque du vaisseau (ADR 0041). Les teintes sont un choix du Copilote, pas
// celles du jeu : aucune couleur, aucun logo n'est repris de CIG. Chacune reste loin du vert, de l'ambre et
// du rouge, qui disent un état, et se lit sur le verre comme sous un texte sombre (tests/couleurs.test.ts).

export interface Marque { nom: string; teinte: string }
/** Par code : le début de la classe du jeu (« DRAK_Cutlass_Black »). */
export const MARQUES: Record<string, Marque> = {
  AEGS: { nom: 'Aegis', teinte: '#97b7f8' },
  ANVL: { nom: 'Anvil', teinte: '#c0c295' },
  ARGO: { nom: 'Argo', teinte: '#ededaa' },
  BANU: { nom: 'Banu', teinte: '#e1a2f4' },
  CNOU: { nom: 'Consolidated Outland', teinte: '#9be6ef' },
  CRUS: { nom: 'Crusader', teinte: '#c2e4f8' },
  DRAK: { nom: 'Drake', teinte: '#dbcfbd' },
  ESPR: { nom: 'Esperia', teinte: '#bba4f8' },
  GAMA: { nom: 'Gatac', teinte: '#f2b4df' },
  GLSN: { nom: 'Grey\'s Market', teinte: '#b6becb' },
  GRIN: { nom: 'Greycat', teinte: '#dfe2bc' },
  KRIG: { nom: 'Kruger', teinte: '#a2a4f8' },
  MISC: { nom: 'MISC', teinte: '#68cdee' },
  MRAI: { nom: 'Mirai', teinte: '#d3a9f9' },
  ORIG: { nom: 'Origin', teinte: '#ebeff4' },
  RSI: { nom: 'RSI', teinte: '#83c1fb' },
  TMBL: { nom: 'Tumbril', teinte: '#c5bf9a' },
  VNCL: { nom: 'Vanduul', teinte: '#df92d8' },
  XNAA: { nom: 'Aopoa', teinte: '#c7c8fb' },
};
/** L'accent d'origine, celui de tokens.css. */
export const GLACIER = '#7fd0ff';

/** La marque d'un vaisseau ; null si l'app ne la connaît pas : elle garde alors le bleu glacier. */
export function marqueDe(classe: string | null | undefined): string | null {
  const code = (classe ?? '').split('_')[0].toUpperCase();
  // Aopoa a deux codes dans le jeu.
  const connu = code === 'XIAN' ? 'XNAA' : code;
  return connu in MARQUES ? connu : null;
}

/** `choix` : « glacier », « vaisseau » ou le code d'une marque. Rend le code à appliquer, null pour le bleu glacier. */
export function accentVoulu(choix: string, classe: string | null | undefined): string | null {
  if (choix === 'vaisseau') return marqueDe(classe);
  return choix in MARQUES ? choix : null;
}

const rvb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
export const enRvb = (hex: string) => rvb(hex).join(', ');

/** Les variables de tokens.css à remplacer. Tout ce qui est « accent » dans l'app en découle. */
export function variables(teinte: string): Record<string, string> {
  const clair = rvb(teinte).map((v) => Math.round(v + (255 - v) * 0.35));
  return {
    '--rvb-accent': enRvb(teinte),
    '--c-accent-texte': `rgb(${clair.join(', ')})`,
    '--chevron': `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='14' height='9' fill='none' stroke='%23${teinte.slice(1)}' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M1.5 1.5 7 7l5.5-5.5'/%3E%3C/svg%3E")`,
  };
}
