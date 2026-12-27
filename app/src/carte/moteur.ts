// Moteur de la carte : caméra, projection, dessin et pointeur. Les lieux viennent de @copilote/carte.
// Rien n'est redessiné tant que rien ne bouge : au repos, la carte ne coûte rien sur le second écran.
import { teinte } from './teinte';
import { add, dot, mul, norme, sub, SYSTEMES, type Atlas, type Genre, type IdSysteme, type Objet, type Trajet, type Vec3 } from '@copilote/carte';
import { creerGlobes, STYLES, STYLE_DEFAUT, type Globes } from './globes';

const IVO = '140,185,255', LIC = '111,227,176';
const FOCALE = 1.45, TAU = Math.PI * 2;
const POLICE = '"Archivo Variable", sans-serif';
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const borne = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
const doux = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);

type Pt2 = [number, number];
type Pt = { x: number; y: number };
type Proj = Pt & { z: number; k: number };
/** Où l'astre est tombé à l'écran à la dernière image. */
type Vu = Proj & { px: number; fo: number };
interface Etiquette { o?: Objet; x: number; y: number; t: string; r: number; taille: number; rang?: number; c: string; dx: number; dy: number; centre?: boolean }
type Boite = [number, number, number, number];
type Cible = { o: Objet; boite: Boite } | { o: Objet; x: number; y: number; r: number; lieu?: boolean; boite?: undefined };
interface Vol { t0: number; duree: number; de: Vec3; vers: Vec3; d0: number; d1: number; haut: number; l0: number; l1: number; i0: number; i1: number }
export interface Marges { g: number; d: number; h: number; b: number }
export interface Ceinture { nom: string; systeme: IdSysteme; rayon_km: number }
/** Un repère du joueur (ADR 0034). `local` : sa place par rapport à l'astre, dans son repère tournant, comme les lieux du paquet. */
export interface RepereCarte { systeme: IdSysteme; astre: Objet | null; local: Vec3; nom: string; ton: 'repere' | 'danger' | 'secours' }
export interface OptionsMoteur {
  fond: HTMLCanvasElement;
  globes: HTMLCanvasElement;
  traits: HTMLCanvasElement;
  /** Repère du joueur, un élément HTML animé en CSS. */
  balise: HTMLElement;
  atlas: Atlas;
  ceintures: Ceinture[];
  surChoix: (o: Objet | null) => void;
  surVue: () => void;
  /** Kilomètres par pixel au centre de la vue. */
  surEchelle: (kmParPx: number) => void;
}

/** Dessins des lieux, sur une grille de 16. */
export const GLYPHES: Record<Genre, string> = {
  ville: 'M2 14V7l3-2v9M5 14V2l4 2v10M9 14V6l5 2v6M1 14h14',
  station: 'M8 1.5l5.6 3.2v6.6L8 14.5l-5.6-3.2V4.7zM8 5.5v5M5.6 8h4.8',
  portail: 'M8 1.5a6.5 6.5 0 100 13 6.5 6.5 0 000-13M8 5a3 3 0 100 6 3 3 0 000-6',
  lagrange: 'M8 2v12M2 8h12',
  avant_poste: 'M2 13a6 6 0 0112 0zM8 7V3M8 3l3 1.2',
  centre: 'M2 13V6l6-3.5L14 6v7zM5.5 13V9h5v4',
  bunker: 'M2 5h12M4 5v4l4 4.5L12 9V5',
  securite: 'M8 1.8l5 2v4c0 3.4-2.2 5.4-5 6.6-2.8-1.2-5-3.2-5-6.6v-4z',
  abri: 'M2 9l6-6 6 6M4 8v5.5h8V8',
  colonie: 'M1.5 13V9l3-2.5L7.5 9v4M7.5 13V7l3.5-3 3.5 3v6M1 13h14',
  village: 'M2 13V8l4-4 4 4M10 13V8l2-2 2 2v5',
  planque: 'M3 5h10v8H3zM3 5l2-2.5h6L13 5M6.5 8h3',
  depot: 'M2.5 6h5v7h-5zM7.5 3h6v10h-6z',
  installation: 'M8 14V6M4.5 14L8 6l3.5 8M3 3.5a7 7 0 0110 0M5.3 5.3a4 4 0 015.4 0',
  course: 'M3 14V2h9l-2 3 2 3H3',
  base_asteroide: 'M3 6l4-4 5 1 2 5-3 5-6 1-3-4z',
  amas: 'M4 4.5a1.5 1.5 0 100 .1M11 3.5a2 2 0 100 .1M7 11a2.5 2.5 0 100 .1M13 11a1 1 0 100 .1',
  antenne: 'M8 14V8M4.5 4.5a5 5 0 017 0M2.5 2.5a7.8 7.8 0 0111 0M8 7a1 1 0 100 .1',
  region: 'M2 3l4-1 4 1.5L14 2v11l-4 1.5L6 13l-4 1z',
  groupe: 'M3 13V9h4v4M9 13V5h4v8M1.5 13h13',
  hub: 'M8 2l6 4v7H2V6zM8 2v11M2 8.5h12',
  planete: 'M8 2a6 6 0 100 12A6 6 0 008 2M2.5 6.5c3 1.5 8 1.5 11 0',
  lune: 'M8 3a5 5 0 100 10A5 5 0 008 3',
  etoile: 'M8 4a4 4 0 100 8 4 4 0 000-8M8 .5v1.5M8 14v1.5M.5 8H2M14 8h1.5',
};
const CHEMINS = Object.fromEntries(Object.entries(GLYPHES).map(([k, d]) => [k, new Path2D(d)])) as Record<Genre, Path2D>;
const RANG: Partial<Record<Genre, number>> = {
  ville: 9,
  station: 7,
  portail: 6,
  hub: 5,
  centre: 4,
  region: 4,
  groupe: 3,
  colonie: 3.5,
  avant_poste: 3.2,
  installation: 3,
  village: 2.6,
  course: 2,
  abri: 2,
  depot: 2,
  planque: 2,
  securite: 1.6,
  bunker: 1.5,
  amas: 1,
  base_asteroide: 0.8,
  lagrange: 0.7,
  antenne: 0.5,
};
/** Place de chaque système dans la vue « Les trois systèmes » (dessin, pas une position du jeu). */
const VERSE: Record<IdSysteme, Pt> = { stanton: { x: -0.52, y: 0.3 }, pyro: { x: 0.5, y: 0.22 }, nyx: { x: 0.02, y: -0.46 } };

export class Moteur {
  vue: 'verse' | 'systeme' = 'systeme';
  systeme: IdSysteme = 'stanton';
  foyer: Objet | null;
  choisi: Objet | null = null;
  ici: Objet | null = null;
  /** Lieux mis en avant par une recherche. */
  mis = new Set<string>();
  /** Les repères du joueur, dessinés par-dessus les lieux. */
  reperes: RepereCarte[] = [];
  /** Genres masqués. */
  masques = new Set<Genre>(['antenne', 'base_asteroide', 'amas', 'lagrange', 'securite', 'bunker']);
  route: (Trajet & { p: number; t0?: number; ids: Set<string> }) | null = null;

  private readonly atlas: Atlas;
  private readonly g1: CanvasRenderingContext2D;
  private readonly g2: CanvasRenderingContext2D;
  private gl: Globes | null = null;
  private readonly reduit = matchMedia('(prefers-reduced-motion: reduce)');
  private readonly taillesObs: ResizeObserver;
  private readonly vus = new Map<Objet, Vu>();
  private readonly etendues: Record<IdSysteme, number>;
  private ciel: [Vec3, number, string][] = [];
  private ceintures: { nom: string; systeme: IdSysteme; r: number; pts: { p: Vec3; force: number }[] }[] = [];
  private cible: Vec3 = [0, 0, 0];
  private dist = 1.35e8;
  private lacet = -1.05;
  private tangage = 0.62;
  private marges: Marges = { g: 0, d: 0, h: 0, b: 0 };
  private vol: Vol | null = null;
  private survol: Objet | null = null;
  private survolSys: IdSysteme | null = null;
  private cibles: Cible[] = [];
  private etiq: Etiquette[] = [];
  private angs: number[] | null = null;
  private att = 0;
  private fonduDe = 0;
  private fondu = 1;
  private echelle = 0;
  private w = 0;
  private h = 0;
  private dpr = 1;
  private cx = 0;
  private cy = 0;
  private f = 1;
  private D: Vec3 = [0, 0, 1];
  private R: Vec3 = [1, 0, 0];
  private H: Vec3 = [0, 1, 0];
  private rot = new Float32Array(9);

  constructor(private readonly opt: OptionsMoteur) {
    this.atlas = opt.atlas;
    this.g1 = opt.fond.getContext('2d')!;
    this.g2 = opt.traits.getContext('2d')!;
    try {
      this.gl = creerGlobes(opt.globes, () => this.redessiner());
    } catch (e) {
      console.warn('Globes en version simple, sans WebGL2 :', e);
    }
    this.etendues = Object.fromEntries(SYSTEMES.map((s) => [s, this.atlas.etendue(s)])) as Record<IdSysteme, number>;
    this.foyer = this.atlas.etoile('stanton');
    this.semis();
    this.brancher();
    this.taillesObs = new ResizeObserver(() => this.taille());
    this.taillesObs.observe(opt.traits.parentElement!);
    this.taille();
    document.fonts?.load(`600 20px ${POLICE}`).then(() => this.redessiner());
  }

  detruire() {
    this.taillesObs.disconnect();
    cancelAnimationFrame(this.att);
    this.att = -1;
    this.gl?.detruire();
  }
  private semis() {
    // étoiles de fond et ceintures, tirage fixe
    let g = 7;
    const al = () => (g = (g * 16807) % 2147483647) / 2147483647;
    const gauss = () => (al() + al() + al() - 1.5) / 1.5;
    this.ciel = Array.from({ length: 520 }, () => {
      const z = al() * 2 - 1,
        a = al() * TAU,
        r = Math.sqrt(1 - z * z);
      return [[r * Math.cos(a), r * Math.sin(a), z], Math.pow(al(), 5) * 1.5 + 0.35, al() < 0.12 ? teinte.accent : al() < 0.1 ? teinte.accent : IVO];
    });
    const anneau = (r: number, l: number, h: number, n: number) =>
      Array.from({ length: n }, () => {
        const a = al() * TAU,
          k = r + gauss() * l;
        return { p: [k * Math.cos(a), k * Math.sin(a), gauss() * h] as Vec3, force: 0.3 + al() * 0.7 };
      });
    this.ceintures = this.opt.ceintures.map((c) => ({ nom: c.nom, systeme: c.systeme, r: c.rayon_km, pts: anneau(c.rayon_km, c.rayon_km * 0.037, c.rayon_km * 0.011, 1200) }));
  }
  // ---- caméra
  private taille() {
    const p = this.opt.traits.parentElement!;
    this.w = p.clientWidth;
    this.h = p.clientHeight;
    this.dpr = Math.min(2, devicePixelRatio || 1);
    for (const c of [this.opt.fond, this.opt.traits]) {
      c.width = Math.round(this.w * this.dpr);
      c.height = Math.round(this.h * this.dpr);
    }
    this.redessiner();
  }
  poserMarges(m: Marges) {
    this.marges = m;
    this.redessiner();
  }
  private base() {
    const cl = Math.cos(this.lacet),
      sl = Math.sin(this.lacet),
      ct = Math.cos(this.tangage),
      st = Math.sin(this.tangage);
    this.D = [ct * cl, ct * sl, st];
    this.R = [-sl, cl, 0];
    this.H = [-st * cl, -st * sl, ct];
    const m = this.marges;
    this.cx = (m.g + this.w - m.d) / 2;
    this.cy = (m.h + this.h - m.b) / 2;
    const cote = Math.min(this.w - m.g - m.d, (this.h - m.h - m.b) * 1.15);
    this.f = cote * FOCALE;
    this.rot = new Float32Array([...this.R, ...this.H, ...this.D]);
  }
  private proj(p: Vec3): Proj | null {
    const v = sub(p, this.cible),
      z = this.dist - dot(v, this.D);
    if (z < this.dist * 1e-4) return null;
    const k = this.f / z;
    return { x: this.cx + dot(v, this.R) * k, y: this.cy - dot(v, this.H) * k, z, k };
  }
  private rayonPx(o: Objet, z: number) {
    const r = o.rayon_km!,
      vrai = z > r * 1.02 ? (this.f * r) / Math.sqrt(z * z - r * r) : 1e4;
    const mini = o.genre === 'etoile' ? 17 : o.genre === 'planete' ? (r > 5000 ? 17 : 13) : 5;
    return Math.max(vrai, mini);
  }
  /** Cadre un objet ; la caméra recule puis revient, pour qu'on comprenne le trajet. */
  aller(o: Objet, { vite = false } = {}) {
    if (this.vue === 'verse' || o.systeme !== this.systeme) {
      this.vue = 'systeme';
      this.systeme = o.systeme;
      const e = this.atlas.etoile(o.systeme);
      this.cible = [...e.pos];
      this.dist = 4e8;
      this.fonduDe = performance.now();
    }
    let cible = o.pos,
      dist: number,
      lacet = this.lacet,
      tangage = this.tangage,
      foyer = o;
    if (o.genre === 'etoile') {
      dist = this.etendues[o.systeme] * 3.75;
      tangage = borne(tangage, 0.5, 1.1);
    } else if (o.astre) {
      dist = o.rayon_km! * (o.genre === 'lune' ? 4.4 : 4.7);
      if (o.ville) {
        lacet = Math.atan2(o.ville[1], o.ville[0]) - 0.35;
        tangage = borne(Math.asin(o.ville[2]) + 0.1, -0.7, 0.7);
      } else tangage = borne(tangage, 0.12, 0.7);
    } else if (o.surAstre) {
      const a = o.surAstre,
        n = o.pos_km;
      foyer = a;
      cible = a.pos;
      dist = Math.max(a.rayon_km! * 3.3, norme(n) * 2.6);
      lacet = Math.atan2(n[1], n[0]) - 0.3;
      tangage = borne(Math.asin(borne(n[2] / norme(n), -1, 1)) + 0.16, -1.3, 1.3);
    } else {
      const p = o.parent;
      dist = p && p.genre !== 'etoile' && p.astre ? norme(sub(o.pos, p.pos)) * 5 : 3.2e7;
    }
    this.foyer = foyer;
    lacet = this.lacet + Math.atan2(Math.sin(lacet - this.lacet), Math.cos(lacet - this.lacet));
    const saut = norme(sub(cible, this.cible)),
      d0 = Math.log(this.dist),
      d1 = Math.log(dist);
    const haut = saut > 0 ? Math.max(0, Math.log(saut * 0.9) - (d0 + d1) / 2) : 0;
    if (vite || this.reduit.matches) {
      this.cible = [...cible];
      this.dist = dist;
      this.lacet = lacet;
      this.tangage = tangage;
      this.vol = null;
    } else
      this.vol = {
        t0: performance.now(),
        duree: borne(650 + 190 * (Math.abs(d1 - d0) + haut), 700, 2100),
        de: [...this.cible],
        vers: [...cible],
        d0,
        d1,
        haut,
        l0: this.lacet,
        l1: lacet,
        i0: this.tangage,
        i1: tangage,
      };
    this.changerVue();
    this.redessiner();
  }
  allerVerse() {
    this.vol = null;
    this.vue = 'verse';
    this.fonduDe = performance.now();
    this.foyer = null;
    this.changerVue();
    this.redessiner();
  }
  remonter() {
    if (this.vue === 'verse') return;
    const f = this.foyer;
    if (!f || f.genre === 'etoile') return this.allerVerse();
    this.aller(f.parent || this.atlas.etoile(this.systeme));
  }
  zoomer(k: number, x?: number, y?: number) {
    if (this.vue === 'verse') {
      if (k < 1) {
        const s = this.systemeSous(x ?? this.cx, y ?? this.cy, 1e9);
        if (s) this.aller(this.atlas.etoile(s));
      }
      return;
    }
    this.vol = null;
    const f = this.foyer;
    if (k < 1 && x !== undefined && y !== undefined) {
      // zoom vers ce que montre la souris
      const s = this.sousPointeur(x, y, 46),
        a = s && (s.astre ? s : s.surAstre);
      let but: Vec3 | null = null;
      if (a && a !== f) {
        this.foyer = a;
      } else if (!a && s && s !== f && !s.surAstre) this.foyer = s;
      but = this.foyer && (this.foyer !== f || (this.dist < 5e7 && this.foyer.genre !== 'etoile')) ? this.foyer.pos : this.pointPlan(x, y);
      if (this.foyer?.surAstre) but = this.foyer.surAstre.pos;
      if (but) this.cible = add(this.cible, mul(sub(but, this.cible), this.foyer !== f || this.foyer?.genre !== 'etoile' ? 0.34 : 1 - k));
    }
    const mini = this.foyer?.rayon_km ? this.foyer.rayon_km * (this.foyer.genre === 'etoile' ? 6 : 1.55) : 2e5;
    this.dist = borne(this.dist * k, mini, 5e8);
    if (k > 1) {
      const fo = this.foyer;
      if (fo && fo.genre !== 'etoile') {
        const p = fo.parent,
          lim = p && p.genre !== 'etoile' ? norme(sub(fo.pos, p.pos)) * 3 : 9e6 + (fo.rayon_km || 0) * 10;
        if (this.dist > lim) {
          this.foyer = p || this.atlas.etoile(this.systeme);
        }
      }
      if (this.foyer?.genre === 'etoile') this.cible = mul(this.cible, 0.88);
      else if (this.foyer) this.cible = add(this.cible, mul(sub(this.foyer.pos, this.cible), 0.25));
      if (this.dist > 4.4e8) return this.allerVerse();
    }
    this.changerVue();
    this.redessiner();
  }
  private pointPlan(x: number, y: number): Vec3 | null {
    const d = add(add(mul(this.R, (x - this.cx) / this.f), mul(this.H, -(y - this.cy) / this.f)), mul(this.D, -1)),
      o = add(this.cible, mul(this.D, this.dist));
    if (Math.abs(d[2]) < 0.06) return null;
    const t = -o[2] / d[2];
    return t > 0 && t < this.dist * 4 ? add(o, mul(d, t)) : null;
  }
  private changerVue() {
    this.opt.surVue();
  }
  // ---- boucle à la demande
  redessiner() {
    if (this.att) return;
    this.att = requestAnimationFrame((t) => {
      this.att = 0;
      this.image(t);
    });
  }
  private image(t: number) {
    if (!this.w) return;
    let encore = false;
    const v = this.vol;
    if (v) {
      const u = borne((t - v.t0) / v.duree, 0, 1),
        e = doux(u),
        p = doux(borne(u / 0.72, 0, 1));
      this.cible = v.de.map((x, i) => lerp(x, v.vers[i], p)) as Vec3;
      this.dist = Math.exp(lerp(v.d0, v.d1, e) + Math.sin(Math.PI * Math.min(1, u * 1.08)) * (u < 0.926 ? 1 : 0) * v.haut);
      this.lacet = lerp(v.l0, v.l1, e);
      this.tangage = lerp(v.i0, v.i1, e);
      if (u >= 1) {
        this.vol = null;
        this.changerVue();
      } else encore = true;
    }
    this.fondu = this.fonduDe && !this.reduit.matches ? borne((t - this.fonduDe) / 420, 0, 1) : 1;
    if (this.fondu < 1) encore = true;
    if (this.route && this.route.p < 1) {
      this.route.p = this.reduit.matches ? 1 : borne((t - (this.route.t0 ??= t)) / 1100, 0, 1);
      encore = true;
    }
    this.base();
    for (const g of [this.g1, this.g2]) {
      g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      g.clearRect(0, 0, this.w, this.h);
    }
    this.gl?.debut(this.w, this.h, this.dpr);
    this.cibles = [];
    this.etiq = [];
    this.dessinerCiel();
    if (this.vue === 'verse') this.dessinerVerse();
    else this.dessinerSysteme();
    const ec = this.dist / this.f;
    if (this.vue !== 'verse' && ec !== this.echelle) {
      this.echelle = ec;
      this.opt.surEchelle(ec);
    }
    if (encore) this.redessiner();
  }
  private dessinerCiel() {
    const g = this.g1,
      f = this.f * 0.8;
    for (const [v, r, c] of this.ciel) {
      const d = dot(v, this.D);
      if (d > -0.15) continue;
      const k = f / -d,
        X = this.cx + dot(v, this.R) * k,
        Y = this.cy - dot(v, this.H) * k;
      if (X < 0 || Y < 0 || X > this.w || Y > this.h) continue;
      g.fillStyle = `rgba(${c},${0.12 + r * 0.26})`;
      g.beginPath();
      g.arc(X, Y, r * 0.8, 0, TAU);
      g.fill();
    }
  }
  private police(p: number, t: number, l = 75) {
    return `${p} ${l === 75 ? 'semi-condensed ' : ''}${t}px ${POLICE}`;
  }
  private boucle(g: CanvasRenderingContext2D, pts: (Pt | null)[], coul: string, l: number) {
    g.beginPath();
    let dedans = false;
    for (const p of pts) {
      if (!p || Math.abs(p.x) > 3e4 || Math.abs(p.y) > 3e4) {
        dedans = false;
        continue;
      }
      if (dedans) g.lineTo(p.x, p.y);
      else g.moveTo(p.x, p.y);
      dedans = true;
    }
    g.strokeStyle = coul;
    g.lineWidth = l;
    g.stroke();
  }
  private angles(a0: number) {
    // points serrés près de l'astre : l'orbite passe juste, même de tout près
    if (!this.angs) {
      const s: number[] = [];
      for (let k = 5e-6; k < 0.035; k *= 1.7) s.push(k);
      for (let k = 0.035; k < Math.PI; k += 0.035) s.push(k);
      s.push(Math.PI);
      this.angs = [
        ...s
          .slice()
          .reverse()
          .map((x) => -x),
        0,
        ...s,
      ];
    }
    return this.angs.map((x) => a0 + x);
  }
  private orbite(o: Objet, centre: Vec3, force: number) {
    const g = this.g1,
      d = sub(o.pos, centre),
      r = Math.hypot(d[0], d[1]),
      a0 = Math.atan2(d[1], d[0]);
    const an = this.angles(a0),
      pts = an.map((a) => this.proj([centre[0] + r * Math.cos(a), centre[1] + r * Math.sin(a), centre[2] + d[2]]));
    this.boucle(g, pts, `rgba(${IVO},${0.13 * force})`, 1);
    const n = an.length,
      m = (n - 1) / 2; // traînée derrière l'astre, comme une gravure qui s'efface
    for (let i = 0; i < m; i += 3) {
      const u = (an[m] - an[m - i]) / 1.5;
      if (u > 1) break;
      const seg = pts.slice(Math.max(0, m - i - 3), m - i + 1);
      if (seg.some((p) => !p || Math.abs(p.x) > 2e4 || Math.abs(p.y) > 2e4)) continue;
      this.boucle(g, seg, `rgba(${teinte.accent},${(1 - u) * 0.62 * force})`, 1.7);
    }
  }
  private cadran() {
    // couronne graduée du système : degrés, distances et règle d'astrolabe
    const g = this.g1,
      R = this.etendues[this.systeme] * 1.24,
      a = borne((this.dist - R * 0.25) / (R * 0.6), 0, 1);
    if (a <= 0) return;
    const P = (r: number, t: number) => this.proj([r * Math.cos(t), r * Math.sin(t), 0]);
    const cercle = (r: number) => Array.from({ length: 145 }, (_, i) => P(r, (i / 144) * TAU));
    this.boucle(g, cercle(R), `rgba(${teinte.accent},${0.42 * a})`, 1.4);
    this.boucle(g, cercle(R * 1.045), `rgba(${teinte.accent},${0.18 * a})`, 1);
    g.beginPath();
    for (let i = 0; i < 180; i++) {
      const t = (i / 180) * TAU,
        l = i % 15 === 0 ? 1.045 : i % 5 === 0 ? 1.03 : 1.015,
        p = P(R, t),
        q = P(R * l, t);
      if (p && q) {
        g.moveTo(p.x, p.y);
        g.lineTo(q.x, q.y);
      }
    }
    g.strokeStyle = `rgba(${teinte.accent},${0.38 * a})`;
    g.lineWidth = 1;
    g.stroke();
    g.font = this.police(500, 13);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = `rgba(${IVO},${0.42 * a})`;
    for (let i = 0; i < 12; i++) {
      const p = P(R * 1.09, (i / 12) * TAU);
      if (p) g.fillText(i * 30 + '°', p.x, p.y);
    }
    const c =
      this.choisi && this.choisi.systeme === this.systeme && this.choisi.genre !== 'etoile' ? this.choisi.surAstre || this.choisi : null;
    if (c) {
      const t = Math.atan2(c.pos[1], c.pos[0]),
        pas = R > 5e7 ? 1e7 : 5e6,
        p0 = P(0, t),
        p1 = P(R * 1.045, t),
        n = [-Math.sin(t), Math.cos(t)];
      if (p0 && p1) {
        g.beginPath();
        g.moveTo(p0.x, p0.y);
        g.lineTo(p1.x, p1.y);
        g.strokeStyle = `rgba(${teinte.accent},${0.5 * a})`;
        g.lineWidth = 1.2;
        g.stroke();
        g.beginPath();
        for (let r = pas; r < R; r += pas) {
          const k = R * 0.011,
            x = r * Math.cos(t),
            y = r * Math.sin(t),
            q = this.proj([x - n[0] * k, y - n[1] * k, 0]),
            s = this.proj([x + n[0] * k, y + n[1] * k, 0]);
          if (q && s) {
            g.moveTo(q.x, q.y);
            g.lineTo(s.x, s.y);
          }
        }
        g.stroke();
      }
    }
  }
  private dessinerSysteme() {
    const g = this.g1,
      G = this.g2,
      objs = this.atlas.parSysteme[this.systeme],
      et = this.atlas.etoile(this.systeme),
      F = this.fondu;
    g.globalAlpha = G.globalAlpha = F;
    this.cadran();
    const loin = borne((this.dist - 6e6) / 3e7, 0, 1);
    for (const c of this.ceintures.filter((c) => c.systeme === this.systeme)) {
      if (loin <= 0) break;
      g.fillStyle = `rgb(${IVO})`;
      for (const { p, force } of c.pts) {
        const q = this.proj(p);
        if (!q || q.x < 0 || q.y < 0 || q.x > this.w || q.y > this.h) continue;
        g.globalAlpha = F * loin * force * 0.42;
        g.fillRect(q.x, q.y, force * 1.5, force * 1.5);
      }
      g.globalAlpha = F;
      const a = this.lacet + 0.55,
        q = this.proj([c.r * Math.cos(a), c.r * Math.sin(a), 0]);
      if (q) this.etiq.push({ x: q.x, y: q.y, t: c.nom, r: 5, c: `rgba(${IVO},${0.5 * loin})`, taille: 14, dx: 0, dy: 12, centre: true });
    }
    // astres, du plus loin au plus proche
    const vus: Objet[] = [];
    for (const o of objs) {
      if (!o.astre) continue;
      const q = this.proj(o.pos);
      if (!q) continue;
      const px = this.rayonPx(o, q.z);
      let fo = 1;
      if (o.autour_de) {
        const p = this.proj(this.atlas.objets.get(o.autour_de)!.pos);
        const e = p ? Math.hypot(p.x - q.x, p.y - q.y) : 99;
        const m = this.mis.has(o.id) ? 6 : 0;
        fo = borne((e - (this.vus.get(this.atlas.objets.get(o.autour_de)!)?.px || 13) - 7 + m) / 12, 0, 1);
        if (o === this.choisi || o === this.foyer) fo = 1;
      }
      this.vus.set(o, { ...q, px, fo });
      if (fo > 0) vus.push(o);
      else this.vus.set(o, { ...q, px, fo: 0 });
    }
    vus.sort((a, b) => this.vus.get(b)!.z - this.vus.get(a)!.z);
    for (const o of vus) {
      if (o.genre === 'etoile') continue;
      const c = o.autour_de ? this.atlas.objets.get(o.autour_de)!.pos : et.pos;
      this.orbite(o, c, (o.autour_de ? this.vus.get(o)!.fo * 0.9 : 1) * borne(1.25 - this.vus.get(o)!.px / 160, 0, 1));
    }
    this.trajet(g);
    const attenue = this.mis.size > 0;
    for (const o of vus) {
      const { x, y, px, fo, z } = this.vus.get(o)!;
      if (x < -px * 5 || y < -px * 5 || x > this.w + px * 5 || y > this.h + px * 5) continue;
      const st = STYLES[o.id] || STYLE_DEFAUT;
      let L = sub(et.pos, o.pos);
      const n = norme(L) || 1;
      L = mul(L, 1 / n);
      let l: Vec3 = [dot(L, this.R), dot(L, this.H), dot(L, this.D)];
      const pr = Math.max(px < 40 ? 0.55 : 0.3, borne((px - 40) / 120, 0, 1)),
        fixe = [-0.52, 0.5, 0.69];
      l = l.map((v, i) => lerp(v, fixe[i], pr)) as Vec3;
      const m = Math.hypot(...l) || 1;
      l = mul(l, 1 / m); // de près, éclairage de lecture : l'heure locale n'est pas connue
      const fond =
        attenue && o.genre !== 'etoile' && !this.mis.has(o.id) && !vus.some((v) => v.autour_de === o.id && this.mis.has(v.id)) ? 0.4 : 1;
      if (!this.gl?.sphere({ x, y, px, d: z / o.rayon_km!, lum: l, rot: this.rot, style: st, ville: o.ville, fondu: fo * F * fond })) {
        const k = g.createRadialGradient(x + l[0] * px * 0.5, y - l[1] * px * 0.5, px * 0.1, x, y, px);
        const h = (v: Vec3) => `rgb(${v.map((c) => Math.round(c * 255))})`;
        k.addColorStop(0, h(st.b));
        k.addColorStop(0.6, h(st.a));
        k.addColorStop(1, '#04070f');
        g.fillStyle = k;
        g.globalAlpha = fo * F * fond;
        g.beginPath();
        g.arc(x, y, px, 0, TAU);
        g.fill();
        g.globalAlpha = F;
      }
      if (this.mis.has(o.id) && fo > 0.3) {
        G.beginPath();
        G.arc(x, y, px + 6, 0, TAU);
        G.strokeStyle = `rgba(${LIC},${0.95 * fo})`;
        G.lineWidth = 2;
        G.stroke();
      }
      this.cibles.push({ o, x, y, r: Math.max(px, 13) });
      const grand = o.genre === 'planete' ? 21 : o.genre === 'etoile' ? 19 : 16;
      if (px < 230 && fo > 0.35)
        this.etiq.push({
          o,
          x,
          y,
          t: o.nom,
          r: px,
          taille: grand,
          rang: o.genre === 'planete' ? 20 : o.genre === 'etoile' ? 14 : 11,
          c: this.mis.has(o.id) ? `rgb(${LIC})` : `rgba(${IVO},${(o.genre === 'etoile' ? 0.6 : 0.95) * fo * fond})`,
          dx: 0,
          dy: px + 8,
          centre: true,
        });
    }
    this.lieux(objs);
    this.dessinerReperes();
    this.marqueurs();
    this.poserEtiquettes();
    g.globalAlpha = G.globalAlpha = 1;
  }
  private cachePar(o: Objet, q: Proj) {
    // derrière un globe ?
    const a = o.surAstre;
    if (o.auSol && a) {
      const v = sub(add(this.cible, mul(this.D, this.dist)), a.pos),
        n = o.pos_km;
      return dot(v, n) < a.rayon_km! * norme(n) * 0.995;
    }
    for (const b of this.atlas.parSysteme[this.systeme]) {
      const v = this.vus.get(b);
      if (v && v.fo > 0 && v.z < q.z && Math.hypot(v.x - q.x, v.y - q.y) < v.px * 0.985) return true;
    }
    return false;
  }
  private dessinerReperes() {
    const G = this.g2;
    for (const r of this.reperes) {
      if (r.systeme !== this.systeme) continue;
      const pos = r.astre ? add(r.astre.pos, r.local) : r.local, q = this.proj(pos);
      if (!q || q.x < -20 || q.y < -20 || q.x > this.w + 20 || q.y > this.h + 20) continue;
      if (r.astre) {
        // De loin, l'astre porte déjà l'œil ; de l'autre côté du globe, le repère ne se voit pas.
        const v = this.vus.get(r.astre);
        if (!v || v.px < 22) continue;
        const camera = sub(add(this.cible, mul(this.D, this.dist)), r.astre.pos);
        if (dot(camera, r.local) < r.astre.rayon_km! * norme(r.local) * 0.995) continue;
      }
      const c = { repere: LIC, danger: '255,107,107', secours: '255,195,90' }[r.ton];
      G.beginPath();
      G.moveTo(q.x, q.y);
      G.lineTo(q.x - 7, q.y - 13);
      G.arc(q.x, q.y - 16, 8, Math.PI * 0.85, Math.PI * 2.15);
      G.closePath();
      G.fillStyle = `rgb(${c})`;
      G.fill();
      G.strokeStyle = 'rgba(6,10,21,.9)';
      G.lineWidth = 1.5;
      G.stroke();
      this.etiq.push({ x: q.x, y: q.y - 14, t: r.nom, r: 10, taille: 15, rang: 45, c: `rgb(${c})`, dx: 14, dy: 0 });
    }
  }
  private lieux(objs: Objet[]) {
    const G = this.g2,
      m = this.mis,
      poses: Pt[] = [],
      poids = (o: Objet) => (o === this.choisi || o === this.ici ? 100 : 0) + (m.has(o.id) ? 50 : 0) + (RANG[o.genre] || 0),
      loin = this.dist > 6e7;
    for (const o of [...objs].sort((a, b) => poids(b) - poids(a))) {
      if (o.astre) continue;
      const fort = o === this.choisi || o === this.ici || o === this.survol || m.has(o.id) || this.route?.ids.has(o.id);
      if (!fort && this.masques.has(o.genre)) continue;
      const q = this.proj(o.pos);
      if (!q || q.x < -20 || q.y < -20 || q.x > this.w + 20 || q.y > this.h + 20) continue;
      const a = o.surAstre || (o.parent?.genre !== 'etoile' && o.parent?.astre ? o.parent : null);
      let fo = 1,
        k = RANG[o.genre] || 1;
      if (a) {
        const v = this.vus.get(a);
        if (!v) continue;
        const seuil = o.genre === 'ville' ? 30 : o.genre === 'station' ? 34 : 78 - k * 4;
        fo = borne((v.px - seuil) / 24, 0, 1);
        if (!o.auSol && v.px < 60 && o.surAstre) fo = Math.min(fo, borne((Math.hypot(v.x - q.x, v.y - q.y) - v.px) / 5, 0, 1));
        if (fort && v.px > 9) fo = Math.max(fo, v.px > 22 ? 1 : 0);
      } else if (o.repere) {
        const p = this.proj(o.parent!.pos),
          e = p ? Math.hypot(p.x - q.x, p.y - q.y) : 0;
        if (o.genre === 'amas') fo = borne((e - 8) / 10, 0, 1);
      } else if (o.genre === 'portail' || o.genre === 'lagrange') {
        if (objs.some((s) => s.repere === o.id && s.genre === 'station') && !fort) continue;
      }
      if (fo <= 0) continue;
      const der = this.cachePar(o, q);
      if (der && !(fort && !o.auSol)) {
        if (!fort || (o.auSol && o !== this.choisi)) continue;
      }
      if (!(fort && o.genre !== 'bunker') && poses.some((p) => Math.abs(p.x - q.x) < 19 && Math.abs(p.y - q.y) < 19)) continue;
      poses.push(q);
      const lointain = loin && !fort && !a && o.parent?.genre !== 'portail';
      const faible = der ? 0.28 : m.size && !fort ? 0.3 : 1;
      const petit = o.genre === 'base_asteroide' || o.genre === 'amas' || o.genre === 'lagrange' || o.genre === 'antenne' || lointain;
      const c = o === this.choisi ? teinte.accent : m.has(o.id) ? LIC : o === this.ici ? teinte.accent : IVO,
        t = (o.genre === 'ville' ? 21 : petit ? 12 : 16) * (fort ? 1.12 : 1),
        al = fo * faible;
      if (!petit || fort) {
        G.beginPath();
        G.arc(q.x, q.y, t * 0.86, 0, TAU);
        G.fillStyle = `rgba(6,10,21,${0.8 * al})`;
        G.fill();
        if (fort || o.genre === 'ville') {
          G.strokeStyle = `rgba(${c},${0.8 * al})`;
          G.lineWidth = o === this.choisi ? 2 : 1.2;
          G.stroke();
        }
      }
      const s = t / 16;
      G.save();
      G.translate(q.x - 8 * s, q.y - 8 * s);
      G.scale(s, s);
      G.lineWidth = 1.35 / s;
      G.lineJoin = G.lineCap = 'round';
      G.strokeStyle = `rgba(${c},${(lointain ? 0.34 : petit && !fort ? 0.6 : 0.95) * al})`;
      G.stroke(CHEMINS[o.genre] || CHEMINS.avant_poste);
      G.restore();
      this.cibles.push({ o, x: q.x, y: q.y, r: 13, lieu: true });
      const nom = o.genre === 'station' ? o.nom.replace(/^[A-Z]{3}-L\d /, '').replace(/ Station$/, '') : o.nom;
      const montrer = fort || (!petit && al > 0.5);
      if (montrer)
        this.etiq.push({
          o,
          x: q.x,
          y: q.y,
          t: nom,
          r: t * 0.86,
          taille: o.genre === 'ville' ? 18 : 15,
          rang: fort ? 40 : k,
          c: `rgba(${c},${0.92 * al})`,
          dx: t * 0.86 + 7,
          dy: 0,
        });
    }
  }
  private trajet(g: CanvasRenderingContext2D) {
    const R = this.route;
    if (!R) return;
    const pas = R.etapes.flatMap((e) => (e.type === 'vol' && e.systeme === this.systeme ? [e] : []));
    if (!pas.length) return;
    const u = 1 - Math.pow(1 - R.p, 3);
    for (const e of pas) {
      const a = this.proj(e.a.pos),
        b0 = this.proj(add(e.a.pos, mul(sub(e.b.pos, e.a.pos), u)));
      if (!a || !b0) continue;
      g.lineCap = 'round';
      for (const [l, c] of [
        [9, `rgba(${teinte.accent},.16)`],
        [2.6, `rgb(${teinte.accent})`],
      ] as [number, string][]) {
        g.beginPath();
        g.moveTo(a.x, a.y);
        g.lineTo(b0.x, b0.y);
        g.strokeStyle = c;
        g.lineWidth = l;
        g.stroke();
      }
      const L = Math.hypot(b0.x - a.x, b0.y - a.y),
        an = Math.atan2(b0.y - a.y, b0.x - a.x);
      g.save();
      g.translate(a.x, a.y);
      g.rotate(an);
      g.strokeStyle = '#060a15';
      g.lineWidth = 1.6;
      g.beginPath();
      if (L < 6000)
        for (let x = 34; x < L - 18; x += 46) {
          g.moveTo(x - 2.5, -3);
          g.lineTo(x + 1.5, 0);
          g.lineTo(x - 2.5, 3);
        }
      g.stroke();
      g.restore();
    }
  }
  private marqueurs() {
    // position du joueur : le halo qui bat est un élément HTML, donc gratuit au repos
    const el = this.opt.balise;
    const o = this.ici;
    let q: Pt | null = null;
    if (o && this.vue === 'systeme' && o.systeme === this.systeme) {
      const p = this.proj(o.pos), v = o.surAstre && this.vus.get(o.surAstre);
      // de loin, le halo entoure la planète ; au dos du globe, il disparaît
      if (v && v.px <= 22) q = v;
      else if (p && !(v && this.cachePar(o, p))) q = p;
    }
    el.hidden = !q;
    if (q) el.style.transform = `translate(${q.x}px,${q.y}px)`;
  }
  private poserEtiquettes() {
    const G = this.g2,
      mis: Boite[] = [],
      pris = (b: Boite) => mis.some((m) => b[0] < m[2] && b[2] > m[0] && b[1] < m[3] && b[3] > m[1]);
    this.etiq.sort((a, b) => Number(!!b.o && b.o === this.choisi) - Number(!!a.o && a.o === this.choisi) || (b.rang || 0) - (a.rang || 0));
    G.textBaseline = 'middle';
    G.lineJoin = 'round';
    for (const c of this.cibles) if (!c.boite && c.lieu) mis.push([c.x - 10, c.y - 10, c.x + 10, c.y + 10]);
    for (const e of this.etiq) {
      G.font = this.police(600, e.taille);
      const l = G.measureText(e.t).width,
        h = e.taille;
      const essais = e.centre
        ? [
            [-l / 2, e.dy + h / 2],
            [-l / 2, -(e.dy + h / 2)],
            [e.r + 9, 0],
            [-e.r - 9 - l, 0],
          ]
        : [
            [e.dx, 0],
            [-e.dx - l, 0],
            [-l / 2, e.r + 11],
            [-l / 2, -e.r - 11],
          ];
      for (const [dx, dy] of essais) {
        const x = e.x + dx,
          y = e.y + dy,
          b: Boite = [x - 4, y - h / 2 - 1, x + l + 4, y + h / 2 + 1];
        if (x < this.marges.g || x + l > this.w - this.marges.d) continue;
        if (pris(b) && e.o !== this.choisi) continue;
        mis.push(b);
        G.textAlign = 'left';
        G.strokeStyle = 'rgba(6,10,21,.85)';
        G.lineWidth = 4;
        G.strokeText(e.t, x, y);
        G.fillStyle = e.c;
        G.fillText(e.t, x, y);
        if (e.o) this.cibles.push({ o: e.o, boite: b });
        break;
      }
    }
  }
  // ---- vue des trois systèmes
  private posVerse(s: IdSysteme) {
    const v = VERSE[s],
      k = Math.min(this.w - this.marges.g - this.marges.d, (this.h - this.marges.h - this.marges.b) * 1.25);
    return { x: this.cx + v.x * k * 0.56, y: this.cy + v.y * k * 0.56 - 14, r: k * 0.178 };
  }
  private systemeSous(x: number, y: number, max = 1.15) {
    let m: IdSysteme | null = null,
      d = max;
    for (const s of SYSTEMES) {
      const p = this.posVerse(s),
        e = Math.hypot(x - p.x, (y - p.y) / 0.6) / p.r;
      if (e < d) {
        d = e;
        m = s;
      }
    }
    return m;
  }
  private dessinerVerse() {
    const g = this.g1,
      G = this.g2,
      F = this.fondu;
    g.globalAlpha = G.globalAlpha = F;
    const fait = new Set();
    for (const o of this.atlas.portails) {
      const cle = [o.systeme, o.vers].sort().join();
      if (fait.has(cle)) continue;
      fait.add(cle);
      const a = this.posVerse(o.systeme),
        b = this.posVerse(o.vers!),
        dx = b.x - a.x,
        dy = b.y - a.y,
        L = Math.hypot(dx, dy),
        ux = dx / L,
        uy = dy / L,
        ra = a.r * 1.22,
        rb = b.r * 1.22,
        aplat = (r: number) => r / Math.hypot(ux, uy / 0.5),
        p = [a.x + ux * aplat(ra), a.y + uy * aplat(ra)],
        q = [b.x - ux * aplat(rb), b.y - uy * aplat(rb)];
      const actif = this.route?.etapes.some((e) => e.type === 'saut' && [e.systeme, e.vers].sort().join() === cle);
      g.beginPath();
      g.moveTo(p[0], p[1]);
      g.lineTo(q[0], q[1]);
      g.setLineDash(actif ? [] : [2, 9]);
      g.lineCap = 'round';
      g.strokeStyle = actif ? `rgb(${teinte.accent})` : `rgba(${IVO},.5)`;
      g.lineWidth = actif ? 3.5 : 2.4;
      g.stroke();
      g.setLineDash([]);
      for (const m of [p, q]) {
        G.beginPath();
        G.arc(m[0], m[1], 6, 0, TAU);
        G.fillStyle = '#060a15';
        G.fill();
        G.strokeStyle = actif ? `rgb(${teinte.accent})` : `rgba(${IVO},.8)`;
        G.lineWidth = 2;
        G.stroke();
      }
    }
    for (const s of SYSTEMES) {
      const p = this.posVerse(s),
        sur = this.survolSys === s,
        r0 = this.etendues[s];
      const k = (r: number) => p.r * Math.pow(r / r0, 0.62);
      for (const o of this.atlas.parSysteme[s].filter((o) => o.genre === 'planete' && !o.autour_de)) {
        const r = k(norme(o.pos));
        g.beginPath();
        g.ellipse(p.x, p.y, r, r * 0.5, 0, 0, TAU);
        g.strokeStyle = `rgba(${IVO},${sur ? 0.34 : 0.17})`;
        g.lineWidth = 1;
        g.stroke();
      }
      g.beginPath();
      g.ellipse(p.x, p.y, p.r * 1.13, p.r * 0.565, 0, 0, TAU);
      g.strokeStyle = `rgba(${teinte.accent},${sur ? 0.95 : 0.4})`;
      g.lineWidth = sur ? 2 : 1.4;
      g.stroke();
      g.beginPath();
      for (let i = 0; i < 72; i++) {
        const a = (i / 72) * TAU,
          l = i % 6 ? 1.155 : 1.185;
        g.moveTo(p.x + p.r * 1.13 * Math.cos(a), p.y + p.r * 0.565 * Math.sin(a));
        g.lineTo(p.x + p.r * l * Math.cos(a), p.y + p.r * l * 0.5 * Math.sin(a));
      }
      g.stroke();
      const rot = this.rot,
        et = this.atlas.etoile(s),
        dess = (o: Objet, x: number, y: number, px: number, lum: Vec3) => {
          const style = STYLES[o.id] || STYLE_DEFAUT;
          if (this.gl?.sphere({ x, y, px, d: 1e5, lum, rot, style, fondu: F })) return;
          g.beginPath();
          g.arc(x, y, px, 0, TAU);
          g.fillStyle = `rgb(${style.b.map((c) => (c * 255) | 0)})`;
          g.fill();
        };
      dess(et, p.x, p.y, p.r * 0.105, [0, 0, 1]);
      const pl = this.atlas.parSysteme[s]
        .filter((o) => o.genre === 'planete' && !o.autour_de)
        .map((o) => {
          const a = Math.atan2(o.pos[1], o.pos[0]),
            r = k(norme(o.pos));
          return { o, x: p.x + r * Math.cos(a), y: p.y - r * 0.5 * Math.sin(a), a };
        })
        .sort((a, b) => a.y - b.y);
      for (const q of pl) {
        const dx = p.x - q.x,
          dy = -(p.y - q.y),
          n = Math.hypot(dx, dy) || 1;
        dess(q.o, q.x, q.y, q.o.rayon_km! > 5000 ? 13 : 9.5, [(dx / n) * 0.62, (dy / n) * 0.62, 0.78]);
      }
      const y = p.y + p.r * 0.6 + 30;
      G.textAlign = 'center';
      G.textBaseline = 'middle';
      G.font = this.police(700, 34);
      G.fillStyle = sur ? `rgb(${teinte.accent})` : `rgb(${IVO})`;
      G.fillText(et.nom, p.x, y);
      const n = this.atlas.parSysteme[s].filter((o) => this.mis.has(o.id)).length;
      G.font = this.police(400, 15, 100);
      G.fillStyle = n ? `rgb(${LIC})` : 'rgb(147,164,191)';
      G.fillText(
        n
          ? `${n} résultat${n > 1 ? 's' : ''} ici`
          : this.ici?.systeme === s
            ? 'Tu es dans ce système'
            : `${pl.length} planète${pl.length > 1 ? 's' : ''}, ${this.atlas.parSysteme[s].filter((o) => !o.astre).length} lieux`,
        p.x,
        y + 25,
      );
    }
    this.opt.balise.hidden = true;
    g.globalAlpha = G.globalAlpha = 1;
  }
  // ---- pointeur
  private sousPointeur(x: number, y: number, marge = 0) {
    let m: Objet | null = null,
      d = 1e9;
    for (const c of this.cibles) {
      let e: number;
      if (c.boite) {
        const b = c.boite;
        if (x < b[0] || x > b[2] || y < b[1] || y > b[3]) continue;
        e = 2;
      } else {
        e = Math.hypot(c.x - x, c.y - y);
        if (e > c.r + 3 + marge) continue;
        if (!c.lieu && c.r > 60) e = 500 + e;
      }
      if (e < d) {
        d = e;
        m = c.o;
      }
    }
    return m;
  }
  private brancher() {
    const el = this.opt.traits,
      pts = new Map<number, [number, number]>();
    let bouge = 0,
      ecart = 0;
    const ici = (e: MouseEvent): [number, number] => {
      const b = el.getBoundingClientRect();
      // la toile peut être agrandie par l'échelle de l'app : on revient à ses propres pixels
      const k = b.width / (el.offsetWidth || b.width) || 1;
      return [(e.clientX - b.left) / k, (e.clientY - b.top) / k];
    };
    el.addEventListener('pointerdown', (e) => {
      el.setPointerCapture(e.pointerId);
      pts.set(e.pointerId, ici(e));
      bouge = 0;
      ecart = 0;
      el.focus({ preventScroll: true });
    });
    el.addEventListener('pointermove', (e) => {
      const p = ici(e),
        a = pts.get(e.pointerId);
      if (!a) {
        const s = this.vue === 'verse' ? null : this.sousPointeur(...p),
          y = this.vue === 'verse' ? this.systemeSous(...p) : null;
        if (s !== this.survol || y !== this.survolSys) {
          this.survol = s;
          this.survolSys = y;
          el.style.cursor = s || y ? 'pointer' : 'grab';
          this.redessiner();
        }
        return;
      }
      const dx = p[0] - a[0],
        dy = p[1] - a[1];
      bouge += Math.abs(dx) + Math.abs(dy);
      pts.set(e.pointerId, p);
      if (pts.size === 2) {
        const [u, v] = [...pts.values()],
          d = Math.hypot(u[0] - v[0], u[1] - v[1]);
        if (ecart) this.zoomer(ecart / d, (u[0] + v[0]) / 2, (u[1] + v[1]) / 2);
        ecart = d;
        return;
      }
      if (bouge < 4 || this.vue === 'verse') return;
      this.vol = null;
      el.style.cursor = 'grabbing';
      if (e.buttons & 2 || e.shiftKey) {
        const k = this.dist / this.f;
        this.cible = add(this.cible, add(mul(this.R, -dx * k), mul(this.H, dy * k)));
      } else {
        this.lacet -= dx * 0.0052;
        this.tangage = borne(this.tangage + dy * 0.0052, -1.45, 1.45);
      }
      this.redessiner();
    });
    const fin = (e: PointerEvent) => {
      if (!pts.delete(e.pointerId)) return;
      ecart = 0;
      el.style.cursor = 'grab';
      if (bouge < 5 && e.type === 'pointerup' && e.button === 0) {
        const p = ici(e);
        if (this.vue === 'verse') {
          const s = this.systemeSous(...p);
          if (s) {
            this.survolSys = null;
            this.aller(this.atlas.etoile(s));
          }
        } else {
          const o = this.sousPointeur(...p, 5);
          this.opt.surChoix(o);
        }
      }
    };
    el.addEventListener('pointerup', fin);
    el.addEventListener('pointercancel', fin);
    el.addEventListener('pointerleave', () => {
      if (this.survol || this.survolSys) {
        this.survol = this.survolSys = null;
        this.redessiner();
      }
    });
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    el.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        const d = e.deltaY * (e.deltaMode ? 30 : 1);
        this.zoomer(Math.exp(borne(d, -160, 160) * 0.0021), ...ici(e));
      },
      { passive: false },
    );
    el.addEventListener('keydown', (e) => {
      const k = { ArrowLeft: [-0.12, 0], ArrowRight: [0.12, 0], ArrowUp: [0, 0.1], ArrowDown: [0, -0.1] }[e.key] as Pt2 | undefined;
      if (k && this.vue !== 'verse') {
        this.vol = null;
        this.lacet += k[0];
        this.tangage = borne(this.tangage + k[1], -1.45, 1.45);
        this.redessiner();
        e.preventDefault();
      } else if (e.key === '+' || e.key === '=') this.zoomer(0.75);
      else if (e.key === '-') this.zoomer(1.33);
    });
  }
  /** Dessine un trajet, ou l'efface. */
  tracer(t: Trajet | null) {
    this.route = t && { ...t, p: 0, ids: new Set(t.etapes.flatMap((e) => (e.type === 'vol' ? [e.a.id, e.b.id] : []))) };
    this.redessiner();
  }
}
