// Lecteur et écrivain XML minimal, sans dépendance : il suffit aux deux formats lus ici
// (fichiers de commandes de Star Citizen, profil Joystick Gremlin). Pas de DTD, pas d'espaces de noms.

export interface Noeud {
  nom: string;
  attrs: Record<string, string>;
  enfants: Noeud[];
  /** Texte direct du nœud (hors enfants), entités décodées, espaces de bord retirés. */
  texte: string;
}

const ENTITES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const decoder = (s: string) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (tout, e: string) => {
    if (e[0] === '#') return String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
    return ENTITES[e.toLowerCase()] ?? tout;
  });
const coder = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Analyse un document XML et rend son élément racine. Lève une erreur si le document est mal formé. */
export function analyser(source: string): Noeud {
  const s = source.charCodeAt(0) === 0xfeff ? source.slice(1) : source;
  const pile: Noeud[] = [];
  let racine: Noeud | null = null;
  let i = 0;
  const erreur = (m: string) => new Error(`XML mal formé (caractère ${i}) : ${m}`);
  while (i < s.length) {
    const lt = s.indexOf('<', i);
    const texte = s.slice(i, lt < 0 ? s.length : lt);
    if (pile.length && texte.trim()) pile[pile.length - 1].texte += decoder(texte.trim());
    if (lt < 0) break;
    i = lt;
    if (s.startsWith('<!--', i)) { const f = s.indexOf('-->', i); if (f < 0) throw erreur('commentaire non fermé'); i = f + 3; continue; }
    if (s.startsWith('<?', i)) { const f = s.indexOf('?>', i); if (f < 0) throw erreur('déclaration non fermée'); i = f + 2; continue; }
    if (s.startsWith('<![CDATA[', i)) {
      const f = s.indexOf(']]>', i); if (f < 0) throw erreur('CDATA non fermé');
      if (pile.length) pile[pile.length - 1].texte += s.slice(i + 9, f);
      i = f + 3; continue;
    }
    if (s.startsWith('<!', i)) { const f = s.indexOf('>', i); if (f < 0) throw erreur('DOCTYPE non fermé'); i = f + 1; continue; }
    if (s[i + 1] === '/') {
      const f = s.indexOf('>', i); if (f < 0) throw erreur('balise fermante non fermée');
      const nom = s.slice(i + 2, f).trim();
      const n = pile.pop();
      if (!n || n.nom !== nom) throw erreur(`</${nom}> ne ferme rien`);
      i = f + 1; continue;
    }
    // Balise ouvrante : nom puis attributs.
    const m = /^<([^\s/>]+)/.exec(s.slice(i, i + 200));
    if (!m) throw erreur('balise illisible');
    const n: Noeud = { nom: m[1], attrs: {}, enfants: [], texte: '' };
    i += m[0].length;
    let ferme = false;
    for (;;) {
      while (i < s.length && /\s/.test(s[i])) i++;
      if (i >= s.length) throw erreur(`<${n.nom}> non fermée`);
      if (s[i] === '>') { i++; break; }
      if (s[i] === '/' && s[i + 1] === '>') { i += 2; ferme = true; break; }
      const a = /^([^\s=/>]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/.exec(s.slice(i, i + 4000));
      if (!a) throw erreur(`attribut illisible dans <${n.nom}>`);
      n.attrs[a[1]] = decoder(a[2] ?? a[3] ?? '');
      i += a[0].length;
    }
    if (pile.length) pile[pile.length - 1].enfants.push(n);
    else if (racine) throw erreur('deux racines');
    else racine = n;
    if (!ferme) pile.push(n);
  }
  if (pile.length) throw erreur(`<${pile[pile.length - 1].nom}> non fermée`);
  if (!racine) throw new Error('XML vide');
  return racine;
}

/** Écrit un nœud comme le jeu le fait : un espace d'indentation par niveau, balises vides auto-fermées. */
export function ecrire(n: Noeud, niveau = 0): string {
  const marge = ' '.repeat(niveau);
  const attrs = Object.entries(n.attrs).map(([k, v]) => ` ${k}="${coder(v)}"`).join('');
  if (!n.enfants.length && !n.texte) return `${marge}<${n.nom}${attrs}/>\n`;
  if (!n.enfants.length) return `${marge}<${n.nom}${attrs}>${coder(n.texte)}</${n.nom}>\n`;
  return `${marge}<${n.nom}${attrs}>\n${n.enfants.map((e) => ecrire(e, niveau + 1)).join('')}${marge}</${n.nom}>\n`;
}

export const enfant = (n: Noeud | undefined, nom: string) => n?.enfants.find((e) => e.nom === nom);
export const enfants = (n: Noeud | undefined, nom: string) => n?.enfants.filter((e) => e.nom === nom) ?? [];
