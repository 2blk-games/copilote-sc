// Rendu des astres en WebGL2 : un quad par sphère, surface calculée dans le shader.
// Aucune image du jeu : les teintes et les reliefs sont dessinés par le Copilote.
//
// Sous Windows, Direct3D déroule toutes les boucles à bornes fixes et recopie chaque fonction appelée. En un
// seul programme, la surface demandait 33 s de compilation sur une RTX 5070, fenêtre figée. D'où trois règles :
// - un programme par type d'astre (uType est une constante), compilé la première fois qu'il sert ;
// - des bornes de boucle multipliées par uN (toujours 1), que le compilateur ne peut pas dérouler ;
// - une compilation en arrière-plan : tant qu'elle n'est pas finie, sphere() répond faux et le moteur dessine un disque.
const VERT = `#version 300 es
in vec2 q; out vec2 p; uniform vec2 uPos,uEch; uniform float uExt;
void main(){ p=q*uExt; gl_Position=vec4(uPos+q*uEch*uExt,0.,1.); }`;
export const fragment = (type: number) => `#version 300 es
precision highp float; precision highp int;
const float uType=${type.toFixed(1)}; uniform int uN;
in vec2 p; out vec4 o;
uniform mat3 uRot; uniform vec3 uL,uA,uB,uC,uAtm,uVille; uniform float uD,uPx,uSeed,uCap,uMer,uNuage,uFade;
float h3(vec3 v){ v=fract(v*vec3(.1031,.1030,.0973)); v+=dot(v,v.yxz+33.33); return fract((v.x+v.y)*v.z); }
vec3 h33(vec3 v){ return vec3(h3(v),h3(v+17.3),h3(v+41.7)); }
float bruit(vec3 x){ vec3 i=floor(x),f=fract(x); f=f*f*(3.-2.*f);
 return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),
            mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fbm(vec3 x){ float a=.5,s=0.; for(int i=0;i<uN*6;i++){ s+=a*bruit(x); x=x*2.03+7.1; a*=.5; } return s; }
float crateres(vec3 x){ vec3 i=floor(x); float s=0.;
 for(int a=-1;a<=uN;a++)for(int b=-1;b<=uN;b++)for(int c=-1;c<=uN;c++){ vec3 g=i+vec3(a,b,c); vec3 r=h33(g); float R=.18+.3*r.x; float d=length(x-g-.15-.7*r)/R;
  s+= d<1. ? (d*d-1.)*.55*R : 0.; s+=exp(-pow((d-1.)*5.,2.))*.22*R; } return s; }
float terre(vec3 w,out float d){ vec3 k=w*1.7+uSeed; float f=fbm(k+.6*vec3(fbm(k+3.1),fbm(k+9.2),fbm(k+5.7))); d=fbm(w*9.+uSeed); return f+(d-.5)*.12+.2*smoothstep(.86,.985,dot(w,uVille)); }
float relief(vec3 w,float fin){
 if(uType<.5) return crateres(w*3.5+uSeed)+crateres(w*8.+uSeed)*.45+(fin>0.?crateres(w*19.+uSeed)*.2*fin:0.)+fbm(w*2.1+uSeed)*.25;
 if(uType<1.5){ float d; float t=terre(w,d); return max(t,uMer)*1.5+d*.16*fin; }
 vec3 c=floor(w*46.); return fbm(w*2.2+uSeed)*.3+h3(c)*.012*fin; }
void main(){
 float r2=dot(p,p), r=sqrt(r2);
 if(uType>8.5){ // étoile : cœur, granulation, couronne
  float core=1.-smoothstep(.96,1.02,r); vec3 n=uRot*vec3(p,sqrt(max(0.,1.-r2)));
  float g=fbm(n*5.+uSeed); float bord=sqrt(max(0.,1.-r2));
  vec3 c=mix(uB,uA,clamp(bord*.75+g*.45,0.,1.)); float cour=pow(max(0.,1.-(r-1.)/(3.6)),4.)*.55*(1.-core);
  float ang=atan(p.y,p.x); cour*=.86+.14*sin(ang*7.+uSeed)*sin(ang*3.+1.);
  o=vec4(c*core+uB*cour,core+cour*.35)*uFade; return; }
 float aa=1.6/uPx; float al=1.-smoothstep(1.-aa,1.+aa*.2,r);
 vec3 n;
 if(uD<60.){ float s=1./sqrt(uD*uD-1.); vec2 q=p/max(1.,r); vec3 d=normalize(vec3(q*s,1.)); float b=uD*d.z; float t=b-sqrt(max(0.,b*b-(uD*uD-1.))); vec3 h=d*t; n=normalize(vec3(h.xy,uD-h.z)); }
 else n=vec3(p,sqrt(max(0.,1.-r2)));
 vec3 w=uRot*n, col; float spec=0.,lum=0.;
 float fin=smoothstep(40.,220.,uPx);
 if(uType<.5){ // lune : mers sombres et cratères
  float f=fbm(w*2.1+uSeed);
  col=mix(uA,uB,smoothstep(.36,.62,f)); col=mix(col,uC,smoothstep(.56,.74,fbm(w*4.3-uSeed))*.7); col*=.82+.36*fbm(w*16.);
  col=mix(col,vec3(.93,.95,.97),uCap>0.?smoothstep(uCap,uCap+.07,abs(w.z)+(f-.5)*.4):0.);
 }else if(uType<1.5){ // monde à relief, mers et calottes
  float d; float t=terre(w,d);
  col=mix(uA,uB,smoothstep(.42,.6,t)); col*=.8+.42*d;
  float mer=1.-smoothstep(uMer-.008,uMer+.012,t); col=mix(col,uC*(.75+.5*smoothstep(uMer-.16,uMer,t)),mer); spec=mer;
  float gl=smoothstep(uCap,uCap+.05,abs(w.z)+(t-.5)*.5); col=mix(col,vec3(.70,.76,.80)*(.72+.42*d),gl); spec*=1.-gl;
 }else if(uType<2.5){ // géante gazeuse : bandes tourmentées
  float tw=fbm(w*vec3(2.5,2.5,5.)+uSeed); float l=w.z*7.+tw*2.1; float b1=.5+.5*sin(l*1.7),b2=fbm(vec3(l*1.4,tw*3.,uSeed));
  col=mix(uA,uB,b1); col=mix(col,uC,smoothstep(.45,.8,b2)*.75); col*=.9+.22*fbm(vec3(w.xy*4.,w.z*26.)+tw*2.);
 }else{ // planète-ville : trame de quartiers
  float f=fbm(w*2.2+uSeed); vec3 c=w*46.; vec3 i=floor(c),fr=fract(c); float bl=h3(i); float rue=min(min(fr.x,fr.y),fr.z);
  col=mix(uA,uB,f)*(.65+.5*bl)*mix(1.,smoothstep(.0,.13,rue)*.35+.65,fin); col=mix(col,uC,smoothstep(.55,.7,f)*.5);
  lum=step(.72,bl)*smoothstep(.35,.6,f)*.9;
 }
 vec3 N=n; if(uPx>14.&&(uType<1.8||uType>2.5)){ float e=max(1.6/uPx,.0035); vec3 X=normalize(vec3(n.z,0.,-n.x)+vec3(1e-4,0.,0.)),Y=cross(n,X);
  vec3 H=vec3(0.); for(int k=0;k<uN*3;k++) H[k]=relief(uRot*normalize(n+(k==1?X*e:k==2?Y*e:vec3(0.))),fin);
  vec2 g=H.yz-H.x; g=clamp(g/e*.19,-.7,.7); N=normalize(n-X*g.x-Y*g.y); }
 float ndl=dot(N,uL), jour=smoothstep(-.12,.5,ndl); float li=.055+1.05*jour*max(0.,ndl*.72+.28);
 vec3 c=col*li;
 c+=vec3(1.,.95,.85)*spec*pow(max(0.,dot(reflect(-uL,n),vec3(0,0,1))),28.)*.45;
 c+=lum*vec3(1.,.72,.34)*(1.-jour)*.8;
 if(uNuage>0.){ float nu=smoothstep(.5,.74,fbm(w*3.1+vec3(fbm(w*4.+uSeed))*1.3-uSeed)); c=mix(c,vec3(.96,.93,.88)*(.05+jour*.98),nu*uNuage); }
 float lim=pow(1.-max(0.,n.z),2.6); float at=smoothstep(-.35,.6,dot(n,uL)); c+=uAtm*lim*at*1.15;
 float ha=r>1.-aa?exp(-(r-1.)*(26.))*smoothstep(-.4,.7,dot(normalize(vec3(p,.0)),uL)+.15)*.55:0.; ha*=1.-smoothstep(1.08,1.15,r);
 vec3 hc=uAtm*ha*(1.-al); o=vec4(c*al+hc,al+dot(hc,vec3(.33)))*uFade;
}`;
type Rvb = [number, number, number];

/** Aspect d'un astre : 0 lune, 1 monde à relief, 2 géante gazeuse, 3 planète-ville, 9 étoile. */
export interface Style { type: number; a: Rvb; b: Rvb; c: Rvb; atm: Rvb; graine: number; cap?: number; mer?: number; nuage?: number }

export interface Sphere {
  x: number;
  y: number;
  /** Rayon à l'écran. */
  px: number;
  /** Distance de la caméra, en rayons. */
  d: number;
  /** Direction de la lumière, dans le repère de la caméra. */
  lum: Rvb;
  /** Rotation de la caméra vers le monde. */
  rot: Float32Array;
  style: Style;
  /** Direction de la ville principale : la terre y est toujours émergée. */
  ville?: Rvb;
  fondu?: number;
}

export interface Globes {
  debut(w: number, h: number, dpr: number): void;
  /** Dessine l'astre ; faux si son programme n'est pas prêt (surPret préviendra) ou si la carte graphique ne répond plus. */
  sphere(b: Sphere): boolean;
  detruire(): void;
}

const UNIFORMES = ['uN', 'uPos', 'uEch', 'uExt', 'uRot', 'uL', 'uA', 'uB', 'uC', 'uAtm', 'uVille', 'uD', 'uPx', 'uSeed', 'uCap', 'uMer', 'uNuage', 'uFade'] as const;
interface Programme {
  pr: WebGLProgram;
  etat: 'attente' | 'pret' | 'echec';
  U: Record<(typeof UNIFORMES)[number], WebGLUniformLocation | null>;
}

export function creerGlobes(canvas: HTMLCanvasElement, surPret: () => void): Globes | null {
  const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'low-power' });
  if (!gl) return null;
  const parallele = gl.getExtension('KHR_parallel_shader_compile');
  const programmes = new Map<number, Programme>();
  let minuteur: ReturnType<typeof setTimeout> | undefined;
  let detruit = false;

  function preparer() {
    gl!.bindBuffer(gl!.ARRAY_BUFFER, gl!.createBuffer());
    gl!.bufferData(gl!.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl!.STATIC_DRAW);
    gl!.enableVertexAttribArray(0);
    gl!.vertexAttribPointer(0, 2, gl!.FLOAT, false, 0, 0);
    gl!.enable(gl!.BLEND);
    gl!.blendFunc(gl!.ONE, gl!.ONE_MINUS_SRC_ALPHA);
  }

  function lancer(type: number): Programme {
    const pr = gl!.createProgram()!;
    for (const [genre, source] of [[gl!.VERTEX_SHADER, VERT], [gl!.FRAGMENT_SHADER, fragment(type)]] as const) {
      const x = gl!.createShader(genre)!;
      gl!.shaderSource(x, source);
      gl!.compileShader(x);
      gl!.attachShader(pr, x);
    }
    gl!.bindAttribLocation(pr, 0, 'q');
    gl!.linkProgram(pr);
    const p: Programme = { pr, etat: 'attente', U: {} as Programme['U'] };
    programmes.set(type, p);
    clearTimeout(minuteur);
    minuteur = setTimeout(surveiller, 30);
    return p;
  }

  /** Demander l'état d'un programme encore en compilation figerait la fenêtre : on attend que l'extension le dise fini. */
  function surveiller() {
    if (detruit || gl!.isContextLost()) return;
    let reste = false, nouveau = false;
    for (const p of programmes.values()) {
      if (p.etat !== 'attente') continue;
      if (parallele && !gl!.getProgramParameter(p.pr, parallele.COMPLETION_STATUS_KHR)) { reste = true; continue; }
      if (gl!.getProgramParameter(p.pr, gl!.LINK_STATUS)) {
        for (const n of UNIFORMES) p.U[n] = gl!.getUniformLocation(p.pr, n);
        p.etat = 'pret';
        nouveau = true;
      } else {
        p.etat = 'echec';
        console.warn('Carte : dessin des globes indisponible.', gl!.getProgramInfoLog(p.pr));
      }
    }
    if (reste) minuteur = setTimeout(surveiller, 50);
    if (nouveau) surPret();
  }

  // Pilote relancé ou mémoire vidée par le jeu : disques simples, puis globes quand la carte graphique revient.
  const perdu = (e: Event) => { e.preventDefault(); programmes.clear(); if (!detruit) surPret(); };
  const revenu = () => { preparer(); surPret(); };
  canvas.addEventListener('webglcontextlost', perdu);
  canvas.addEventListener('webglcontextrestored', revenu);
  preparer();

  let W0 = 1, H0 = 1, D0 = 1;
  return {
    debut(w, h, dpr) {
      const W = Math.round(w * dpr),
        H = Math.round(h * dpr);
      if (canvas.width !== W || canvas.height !== H) {
        canvas.width = W;
        canvas.height = H;
      }
      gl.viewport(0, 0, W, H);
      W0 = w;
      H0 = h;
      D0 = dpr;
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
    },
    sphere(b) {
      if (gl.isContextLost()) return false;
      const s = b.style,
        p = programmes.get(s.type) ?? lancer(s.type);
      if (p.etat !== 'pret') return false;
      const U = p.U,
        v = b.ville ?? [0, 0, 0];
      gl.useProgram(p.pr);
      gl.uniform1i(U.uN, 1);
      gl.uniform2f(U.uPos, (b.x / W0) * 2 - 1, 1 - (b.y / H0) * 2);
      gl.uniform2f(U.uEch, (b.px / W0) * 2, (b.px / H0) * 2);
      gl.uniform1f(U.uExt, s.type === 9 ? 4.6 : 1.15);
      gl.uniformMatrix3fv(U.uRot, false, b.rot);
      gl.uniform3fv(U.uL, b.lum);
      gl.uniform3fv(U.uA, s.a);
      gl.uniform3fv(U.uB, s.b);
      gl.uniform3fv(U.uC, s.c);
      gl.uniform3fv(U.uAtm, s.atm);
      gl.uniform3f(U.uVille, v[0], v[1], v[2]);
      gl.uniform1f(U.uD, Math.max(1.02, Math.min(1e6, b.d)));
      gl.uniform1f(U.uPx, b.px * D0);
      gl.uniform1f(U.uSeed, s.graine);
      gl.uniform1f(U.uCap, s.cap || 0);
      gl.uniform1f(U.uMer, s.mer || 0);
      gl.uniform1f(U.uNuage, s.nuage || 0);
      gl.uniform1f(U.uFade, b.fondu ?? 1);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      return true;
    },
    detruire() {
      detruit = true;
      clearTimeout(minuteur);
      canvas.removeEventListener('webglcontextlost', perdu);
      canvas.removeEventListener('webglcontextrestored', revenu);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}
const c = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as Rvb;
const S = (type: number, a: string, b: string, cc: string, atm: string, graine: number, o: Partial<Style> = {}): Style => ({ type, a: c(a), b: c(b), c: c(cc), atm: c(atm), graine, ...o });
/** Teintes du Copilote pour chaque astre (choix de dessin, pas une donnée du jeu). */
export const STYLES: Record<string, Style> = {
  'stanton-stanton': S(9, '#fff4da', '#f0a63c', '#fff4da', '#f0a63c', 1),
  'pyro-pyro': S(9, '#ffdca8', '#e2572a', '#ffdca8', '#e2572a', 4),
  'nyx-nyx': S(9, '#ffffff', '#9fc3dc', '#ffffff', '#9fc3dc', 7),
  'stanton-hurston': S(1, '#6d4a30', '#b98a58', '#3f4a45', '#d99a5c', 3.1, { cap: 1.05, mer: 0.33, nuage: 0.42 }),
  'stanton-arial': S(0, '#a8602a', '#dc9a4e', '#5e3820', '#e9ac4c', 11),
  'stanton-aberdeen': S(0, '#b98f3c', '#e8cf7c', '#7a5a22', '#e3c55e', 12),
  'stanton-magda': S(0, '#a07a6c', '#d6b3a0', '#6f5148', '#c9a08e', 13),
  'stanton-ita': S(0, '#6c7360', '#a7a98d', '#4b4f42', '#a7ad8f', 14),
  'stanton-crusader': S(2, '#d9a583', '#f3dcc0', '#b9766b', '#ffd9b4', 5.2),
  'stanton-cellin': S(0, '#6f7684', '#b7bcc4', '#474d59', '#aab4c4', 15),
  'stanton-daymar': S(0, '#b58b62', '#e2c298', '#7d5b3d', '#e0b98c', 16),
  'stanton-yela': S(0, '#8c93a3', '#d5dae0', '#5b6270', '#c4d3e0', 17, { cap: 0.8 }),
  'stanton-arccorp': S(3, '#7a4a30', '#c98a5a', '#d9b48a', '#e88f58', 8.4),
  'stanton-lyria': S(0, '#6f8094', '#cfdbe4', '#48566a', '#b4cde2', 18, { cap: 0.72 }),
  'stanton-wala': S(0, '#5f7f86', '#a8c2bf', '#8a6f86', '#9cc4c4', 19),
  'stanton-microtech': S(1, '#5f7468', '#c9d3d4', '#2f5870', '#a9d3ea', 9.3, { cap: 0.52, mer: 0.44, nuage: 0.55 }),
  'stanton-calliope': S(0, '#6d7686', '#c3ccd6', '#444c5c', '#b8cde0', 20, { cap: 0.7 }),
  'stanton-clio': S(0, '#6c7d72', '#c7d2ca', '#4a5a50', '#b8d2c4', 21, { cap: 0.62 }),
  'stanton-euterpe': S(0, '#8792a2', '#e0e6ea', '#5a6474', '#c8dbe8', 22, { cap: 0.55 }),
  'pyro-pyro-i': S(0, '#3d3733', '#7f6656', '#a34a28', '#c4683a', 23),
  'pyro-monox': S(1, '#8a4a34', '#cf8a58', '#5a2c22', '#e98a5a', 24.6, { cap: 1.1, mer: 0.3, nuage: 0.25 }),
  'pyro-bloom': S(1, '#7a5a26', '#c09a48', '#59402a', '#e0b25c', 25.2, { cap: 0.78, mer: 0.34, nuage: 0.3 }),
  'pyro-pyro-v': S(2, '#7f9a5e', '#cdd8a0', '#56774f', '#c6e09a', 26.5),
  'pyro-ignis': S(0, '#a8624e', '#d9a28c', '#6d3a2e', '#d98a72', 27),
  'pyro-vatra': S(0, '#7e8468', '#b9bc96', '#54593f', '#b4bd8f', 28),
  'pyro-adir': S(0, '#6f6d7c', '#adaab6', '#474554', '#aaa8bc', 29),
  'pyro-fairo': S(0, '#84392f', '#bf6c58', '#53201a', '#d26a56', 30),
  'pyro-fuego': S(0, '#b2854a', '#e6c184', '#74532a', '#e8ba70', 31),
  'pyro-vuur': S(0, '#7d8f80', '#b9c6b6', '#525f54', '#b2c8b4', 32),
  'pyro-pyro-iv': S(0, '#8a5c40', '#c6956c', '#573524', '#d29668', 33),
  'pyro-terminus': S(1, '#3c4148', '#7a7f80', '#272d35', '#93a2ac', 34.4, { cap: 0.82, mer: 0.33, nuage: 0.15 }),
  'nyx-nyx-i': S(1, '#5c7145', '#b8a468', '#33616a', '#b9d9c8', 35.7, { cap: 0.8, mer: 0.45, nuage: 0.6 }),
};
export const STYLE_DEFAUT = S(0, '#6b6259', '#a89a8a', '#4a423a', '#c0b09c', 40);
