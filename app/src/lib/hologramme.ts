// Rendu « hologramme » d'un modèle 3D (three.js) : le vaisseau piloté ou l'armure, tirés du jeu du joueur
// (.glb du dossier local des hologrammes), ou un objet construit par l'app (la roche du minage).
// Le modèle est d'abord dessiné en profondeur seule, puis en lumière : on ne voit que sa surface,
// avec un liseré lumineux et des lignes de balayage. Ivoire en temps normal, la couleur vire au laiton
// puis au vermillon quand l'état baisse (couleurs de l'identité, packages/ui/src/styles/tokens.css).
import { echelleActuelle } from './echelle';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

// Les morceaux « skinning » de three.js sont inclus : un personnage articulé garde sa pose.
const vertex = /* glsl */ `
  #include <common>
  #include <skinning_pars_vertex>
  varying vec3 vNormale;
  varying vec3 vVue;
  varying float vHauteur;
  void main() {
    #include <beginnormal_vertex>
    #include <skinbase_vertex>
    #include <skinnormal_vertex>
    #include <begin_vertex>
    #include <skinning_vertex>
    vec4 monde = modelMatrix * vec4(transformed, 1.0);
    vNormale = normalize(normalMatrix * objectNormal);
    vec4 vue = viewMatrix * monde;
    vVue = normalize(-vue.xyz);
    vHauteur = monde.y;
    gl_Position = projectionMatrix * vue;
  }`;

const vertexProfondeur = /* glsl */ `
  #include <common>
  #include <skinning_pars_vertex>
  void main() {
    #include <skinbase_vertex>
    #include <begin_vertex>
    #include <skinning_vertex>
    gl_Position = projectionMatrix * modelViewMatrix * vec4(transformed, 1.0);
  }`;

const fragment = /* glsl */ `
  uniform vec3 uCouleur;
  uniform float uTemps;
  uniform float uEchelle;
  uniform float uCorps;
  varying vec3 vNormale;
  varying vec3 vVue;
  varying float vHauteur;
  void main() {
    float face = abs(dot(normalize(vNormale), vVue));
    float lisere = pow(1.0 - face, 2.4);
    // trame fine, à l'échelle de l'écran
    float lignes = 0.84 + 0.16 * step(0.5, fract(gl_FragCoord.y / 3.0));
    // une bande plus claire traverse le modèle de bas en haut
    float bande = 1.0 - smoothstep(0.0, 0.06, abs(fract(vHauteur / uEchelle * 0.9 - uTemps * 0.12) - 0.5));
    float lumiere = (uCorps * (0.35 + 0.65 * face) + lisere * 1.1) * lignes + bande * 0.22;
    gl_FragColor = vec4(uCouleur * lumiere, 1.0);
  }`;

const SAIN = '#e9dcc4';
const LAITON = '#e9ac4c';
const VERMILLON = '#f4604a';

type Cadrage = 'vaisseau' | 'debout';

export interface OptionsModele {
  /** Les maillages dont le nom correspond ne sont pas affichés (cheveux, yeux…). */
  masquer?: RegExp;
  /** `vaisseau` : il tourne, vu d'au-dessus. `debout` : un personnage vu de face, qui se balance d'un quart de tour
   * (les modèles tirés du jeu regardent vers l'arrière de la scène : on les retourne). */
  cadrage?: Cadrage;
  /** Trace les arêtes vives au-delà de cet angle, en degrés (maillages rigides seulement). */
  aretes?: number;
}

export class Hologramme {
  private rendu: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(30, 1, 0.1, 5000);
  private pivot = new THREE.Group();
  private materiau: THREE.ShaderMaterial;
  private profondeur: THREE.ShaderMaterial;
  private horloge = new THREE.Clock();
  private boucle = 0;
  private observateur: ResizeObserver;
  private animation: THREE.AnimationMixer | null = null;
  private vitesse = 0.25;
  private angle = 0;
  private elanRestant = 0;
  private echelleVoulue = 1;
  private traits: THREE.LineBasicMaterial;
  private cadrage: Cadrage = 'vaisseau';
  private demiLargeur = 1;
  private demiHauteur = 1;

  constructor(private toile: HTMLCanvasElement) {
    this.rendu = new THREE.WebGLRenderer({ canvas: toile, antialias: true, alpha: true });
    this.rendu.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.materiau = new THREE.ShaderMaterial({
      vertexShader: vertex,
      fragmentShader: fragment,
      uniforms: { uCouleur: { value: new THREE.Color(SAIN) }, uTemps: { value: 0 }, uEchelle: { value: 10 }, uCorps: { value: 0.16 } },
      transparent: true,
      depthWrite: false,
      depthFunc: THREE.LessEqualDepth,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    // Passe de profondeur : écrit la surface sans la colorier, pour cacher ce qui est derrière.
    this.profondeur = new THREE.ShaderMaterial({
      vertexShader: vertexProfondeur,
      fragmentShader: 'void main() { gl_FragColor = vec4(0.0); }',
      colorWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
    });
    // Arêtes vives, tracées par-dessus la surface (modèles à facettes).
    this.traits = new THREE.LineBasicMaterial({ color: SAIN, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false });
    this.scene.add(this.pivot);
    this.observateur = new ResizeObserver(() => this.taille());
    this.observateur.observe(toile);
    this.taille();
    // « Réduire les animations » : le modèle reste immobile, de trois quarts.
    const immobile = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const tourner = () => {
      this.boucle = requestAnimationFrame(tourner);
      const dt = this.horloge.getDelta();
      const t = this.horloge.elapsedTime;
      this.materiau.uniforms.uTemps.value = immobile ? 0 : t;
      // l'élan retombe en une seconde environ, la taille rejoint sa cible en douceur
      this.elanRestant *= Math.exp(-dt * 3.2);
      this.angle += (this.vitesse + this.elanRestant) * dt;
      const k = immobile ? 1 : 1 - Math.exp(-dt * 6);
      this.pivot.scale.setScalar(this.pivot.scale.x + (this.echelleVoulue - this.pivot.scale.x) * k);
      if (this.cadrage === 'debout') this.pivot.rotation.y = Math.PI + (immobile ? 0.45 : Math.sin(t * this.vitesse) * 0.75);
      else this.pivot.rotation.y = immobile ? 0.6 : this.angle;
      if (!immobile) this.animation?.update(dt * 0.5);
      this.rendu.render(this.scene, this.camera);
    };
    tourner();
  }

  private taille() {
    const l = this.toile.clientWidth || 1;
    const h = this.toile.clientHeight || 1;
    // l'interface agrandie étire la toile : on dessine plus fin pour rester net
    this.rendu.setPixelRatio(Math.min(window.devicePixelRatio * echelleActuelle(), 2.5));
    this.rendu.setSize(l, h, false);
    this.camera.aspect = l / h;
    this.camera.updateProjectionMatrix();
    this.placerCamera();
  }

  private vider() {
    this.animation?.stopAllAction();
    this.animation = null;
    this.pivot.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
    this.pivot.clear();
    this.pivot.scale.setScalar(1);
    this.echelleVoulue = 1;
  }

  /** Donne à chaque maillage la matière de l'hologramme et lui ajoute son double « profondeur ». */
  private habiller(modele: THREE.Object3D, masquer?: RegExp) {
    const maillages: THREE.Mesh[] = [];
    modele.traverse((o) => { if ((o as THREE.Mesh).isMesh) maillages.push(o as THREE.Mesh); });
    for (const m of maillages) {
      // le chargeur glTF remplace les caractères spéciaux des noms : on regarde aussi le parent
      if (masquer && (masquer.test(m.name) || masquer.test(m.parent?.name ?? ''))) { m.visible = false; continue; }
      if (!m.geometry.attributes.normal) m.geometry.computeVertexNormals();
      m.material = this.materiau;
      m.renderOrder = 1;
      const peau = m as THREE.SkinnedMesh;
      let double: THREE.Mesh;
      if (peau.isSkinnedMesh) {
        const d = new THREE.SkinnedMesh(m.geometry, this.profondeur);
        d.bind(peau.skeleton, peau.bindMatrix);
        double = d;
      } else {
        double = new THREE.Mesh(m.geometry, this.profondeur);
      }
      double.position.copy(m.position);
      double.quaternion.copy(m.quaternion);
      double.scale.copy(m.scale);
      double.frustumCulled = m.frustumCulled = !peau.isSkinnedMesh;
      double.renderOrder = 0;
      m.parent?.add(double);
    }
  }

  private cadrer(modele: THREE.Object3D, cadrage: Cadrage) {
    const { centre, dim } = boiteRobuste(modele);
    modele.position.sub(centre);
    this.pivot.add(modele);
    this.materiau.uniforms.uEchelle.value = Math.max(dim.y, 0.01);
    this.cadrage = cadrage;
    // Le modèle tourne : sa largeur à l'écran peut atteindre sa plus grande dimension au sol.
    this.demiLargeur = Math.max(dim.x, dim.z) / 2;
    this.demiHauteur = dim.y / 2;
    this.placerCamera();
  }

  /** Recule la caméra jusqu'à ce que le modèle tienne en largeur comme en hauteur. */
  private placerCamera() {
    const marge = this.cadrage === 'debout' ? 1.12 : 1.14;
    const tan = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    const plongee = this.cadrage === 'debout' ? 0.06 : 0.45;
    // vu d'au-dessus, la profondeur du modèle compte aussi dans la hauteur à l'écran
    const hauteur = this.demiHauteur + this.demiLargeur * plongee;
    const d = Math.max(hauteur / tan, this.demiLargeur / (tan * this.camera.aspect)) * marge + this.demiLargeur * 0.5;
    if (!(d > 0)) return;
    this.camera.position.set(0, d * plongee, d);
    this.camera.near = d / 100;
    this.camera.far = d * 10;
    this.camera.lookAt(0, 0, 0);
    this.camera.updateProjectionMatrix();
  }

  /** Charge un .glb. Un personnage garde la pose de sa première animation, jouée au ralenti. */
  async charger(octets: ArrayBuffer, options: OptionsModele = {}) {
    const gltf = await new GLTFLoader().parseAsync(octets, '');
    this.vider();
    const modele = gltf.scene;
    this.habiller(modele, options.masquer);
    if (options.aretes) this.tracerAretes(modele, options.aretes);
    if (gltf.animations.length) {
      this.animation = new THREE.AnimationMixer(modele);
      this.animation.clipAction(gltf.animations[0]).play();
      this.animation.update(0);
      modele.updateMatrixWorld(true);
    }
    this.cadrer(modele, options.cadrage ?? 'vaisseau');
  }

  /** Ajoute les arêtes où deux faces font un angle de plus de `seuil` degrés. */
  private tracerAretes(objet: THREE.Object3D, seuil: number) {
    const maillages: THREE.Mesh[] = [];
    objet.traverse((o) => {
      const m = o as THREE.Mesh;
      // un maillage articulé se déforme : ses arêtes ne suivraient pas
      if (m.isMesh && m.material === this.materiau && !(m as THREE.SkinnedMesh).isSkinnedMesh) maillages.push(m);
    });
    for (const m of maillages) {
      const lignes = new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry, seuil), this.traits);
      lignes.renderOrder = 2;
      m.add(lignes);
    }
  }

  /** Affiche un objet construit par l'app. `aretes` : trace aussi ses arêtes vives (objet à facettes). */
  montrer(objet: THREE.Object3D, aretes = false) {
    this.vider();
    this.habiller(objet);
    if (aretes) this.tracerAretes(objet, 16);
    this.cadrer(objet, 'vaisseau');
  }

  /** Taille de l'objet à l'écran, 1 = plein cadre. Le changement se fait en douceur. */
  echelle(k: number) {
    this.echelleVoulue = k;
  }

  /** Donne un coup d'élan à la rotation : elle s'emballe puis se cale (changement de verdict, de vaisseau). */
  elan(force = 4) {
    this.elanRestant = force;
  }

  /** Remplissage de la surface, de 0 (liseré seul) à 1 (plein). */
  corps(valeur: number) {
    this.materiau.uniforms.uCorps.value = valeur;
  }

  /** Vitesse de rotation, en radians par seconde. */
  rotation(vitesse: number) {
    this.vitesse = vitesse;
  }

  /** État de 0 à 1 (coque, santé) : ivoire, puis laiton sous 60 %, vermillon sous 30 %. */
  etat(niveau: number | null) {
    this.couleur(niveau == null || niveau > 0.6 ? SAIN : niveau > 0.3 ? LAITON : VERMILLON);
  }

  couleur(c: string) {
    this.materiau.uniforms.uCouleur.value.set(c);
    this.traits.color.set(c);
  }

  detruire() {
    cancelAnimationFrame(this.boucle);
    this.observateur.disconnect();
    this.vider();
    this.materiau.dispose();
    this.profondeur.dispose();
    this.traits.dispose();
    this.rendu.dispose();
  }
}

/** Boîte des sommets entre 1 % et 99 % sur chaque axe : ignore les pièces isolées loin du modèle. */
function boiteRobuste(modele: THREE.Object3D) {
  modele.updateMatrixWorld(true);
  const xs: number[] = [], ys: number[] = [], zs: number[] = [];
  const v = new THREE.Vector3();
  modele.traverse((o) => {
    const m = o as THREE.Mesh;
    const pos = m.isMesh && m.visible ? m.geometry.attributes.position : null;
    if (!pos) return;
    const pas = Math.max(1, Math.floor(pos.count / 2000));
    for (let i = 0; i < pos.count; i += pas) {
      // un maillage articulé est mesuré dans sa pose, pas bras écartés
      m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld);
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
