// Rendu « hologramme » d'un modèle .glb tiré du jeu du joueur (three.js) : liseré lumineux,
// lignes de balayage, rotation lente. Ivoire en temps normal, la couleur vire au laiton puis au vermillon
// quand la coque baisse (couleurs de l'identité, voir packages/ui/src/styles/tokens.css).
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

const vertex = /* glsl */ `
  varying vec3 vNormale;
  varying vec3 vVue;
  varying float vHauteur;
  void main() {
    vec4 monde = modelMatrix * vec4(position, 1.0);
    vNormale = normalize(normalMatrix * normal);
    vec4 vue = viewMatrix * monde;
    vVue = normalize(-vue.xyz);
    vHauteur = monde.y;
    gl_Position = projectionMatrix * vue;
  }`;

const fragment = /* glsl */ `
  uniform vec3 uCouleur;
  uniform float uTemps;
  uniform float uEchelle;
  varying vec3 vNormale;
  varying vec3 vVue;
  varying float vHauteur;
  void main() {
    float lisere = pow(1.0 - abs(dot(normalize(vNormale), vVue)), 2.2);
    float balayage = 0.55 + 0.45 * step(0.5, fract(vHauteur / uEchelle * 60.0 - uTemps * 0.6));
    float vague = smoothstep(0.0, 0.08, abs(fract(vHauteur / uEchelle * 0.8 - uTemps * 0.15) - 0.5));
    float a = (0.06 + lisere * 0.85) * balayage * (0.75 + 0.25 * vague);
    gl_FragColor = vec4(uCouleur * (0.4 + lisere * 1.2), a);
  }`;

const SAIN = '#e9dcc4';

export class Hologramme {
  private rendu: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(30, 1, 0.1, 5000);
  private pivot = new THREE.Group();
  private materiau: THREE.ShaderMaterial;
  private horloge = new THREE.Clock();
  private boucle = 0;
  private observateur: ResizeObserver;

  constructor(private toile: HTMLCanvasElement) {
    this.rendu = new THREE.WebGLRenderer({ canvas: toile, antialias: true, alpha: true });
    this.rendu.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.materiau = new THREE.ShaderMaterial({
      vertexShader: vertex,
      fragmentShader: fragment,
      uniforms: { uCouleur: { value: new THREE.Color(SAIN) }, uTemps: { value: 0 }, uEchelle: { value: 10 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    this.scene.add(this.pivot);
    this.observateur = new ResizeObserver(() => this.taille());
    this.observateur.observe(toile);
    this.taille();
    const tourner = () => {
      this.boucle = requestAnimationFrame(tourner);
      const t = this.horloge.getElapsedTime();
      this.materiau.uniforms.uTemps.value = t;
      this.pivot.rotation.y = t * 0.25;
      this.rendu.render(this.scene, this.camera);
    };
    tourner();
  }

  private taille() {
    const l = this.toile.clientWidth || 1;
    const h = this.toile.clientHeight || 1;
    this.rendu.setSize(l, h, false);
    this.camera.aspect = l / h;
    this.camera.updateProjectionMatrix();
  }

  async charger(octets: ArrayBuffer) {
    const gltf = await new GLTFLoader().parseAsync(octets, '');
    this.pivot.clear();
    const modele = gltf.scene;
    modele.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        const m = o as THREE.Mesh;
        if (!m.geometry.attributes.normal) m.geometry.computeVertexNormals();
        m.material = this.materiau;
      }
    });
    // centre le vaisseau et place la caméra en trois quarts avant, au-dessus
    const { centre, dim } = boiteRobuste(modele);
    modele.position.sub(centre);
    this.pivot.add(modele);
    const rayon = Math.max(dim.x, dim.y, dim.z) / 2;
    this.materiau.uniforms.uEchelle.value = Math.max(dim.y, 1);
    const d = rayon / Math.sin(THREE.MathUtils.degToRad(this.camera.fov / 2)) * 0.72;
    this.camera.position.set(0, d * 0.45, d);
    this.camera.near = d / 100;
    this.camera.far = d * 10;
    this.camera.lookAt(0, 0, 0);
    this.camera.updateProjectionMatrix();
  }

  /** coque de 0 à 1 : ivoire, puis laiton sous 60 %, vermillon sous 30 %. */
  etat(coque: number | null) {
    const c = coque == null || coque > 0.6 ? SAIN : coque > 0.3 ? '#e9ac4c' : '#f4604a';
    this.materiau.uniforms.uCouleur.value.set(c);
  }

  detruire() {
    cancelAnimationFrame(this.boucle);
    this.observateur.disconnect();
    this.pivot.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
    this.materiau.dispose();
    this.rendu.dispose();
  }
}

/** Boîte des sommets entre 1 % et 99 % sur chaque axe : ignore les pièces isolées loin du vaisseau. */
function boiteRobuste(modele: THREE.Object3D) {
  modele.updateMatrixWorld(true);
  const xs: number[] = [], ys: number[] = [], zs: number[] = [];
  const v = new THREE.Vector3();
  modele.traverse((o) => {
    const m = o as THREE.Mesh;
    const pos = m.isMesh ? m.geometry.attributes.position : null;
    if (!pos) return;
    const pas = Math.max(1, Math.floor(pos.count / 2000));
    for (let i = 0; i < pos.count; i += pas) {
      v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
      xs.push(v.x); ys.push(v.y); zs.push(v.z);
    }
  });
  const borne = (t: number[]) => {
    t.sort((a, b) => a - b);
    return [t[Math.floor(t.length * 0.01)] ?? 0, t[Math.floor(t.length * 0.99)] ?? 0];
  };
  const [x0, x1] = borne(xs), [y0, y1] = borne(ys), [z0, z1] = borne(zs);
  return { centre: new THREE.Vector3((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), dim: new THREE.Vector3(x1 - x0, y1 - y0, z1 - z0) };
}

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '');

/** Trouve l'entrée de l'index qui correspond au nom donné par la télémétrie ou le Game.log. */
export function trouverVaisseau(
  index: Record<string, { nom: string; fichier?: string }>,
  nom: string | null | undefined,
): { classe: string; nom: string; fichier?: string } | null {
  if (!nom) return null;
  const n = norm(nom);
  const entrees = Object.entries(index).map(([classe, v]) => ({ classe, ...v }));
  const parClasse = entrees.find((e) => norm(e.classe) === n);
  if (parClasse) return parClasse;
  const candidats = entrees.filter((e) => norm(e.nom) === n || norm(e.nom).endsWith(n) || n.endsWith(norm(e.nom)));
  candidats.sort((a, b) => Number(!!b.fichier) - Number(!!a.fichier) || a.classe.length - b.classe.length);
  return candidats[0] ?? null;
}
