// Rendu d'un modèle 3D (three.js) : le vaisseau piloté ou l'armure, tirés du jeu du joueur
// (.glb du dossier local des hologrammes), ou un objet construit par l'app (la roche du minage).
// Un modèle du jeu garde ses vraies couleurs (matieres.ts, ADR 0029) ; un liseré dit l'état de sa coque.
// Un ancien modèle nu, ou la roche, est en « hologramme » : il est d'abord dessiné en profondeur
// seule, puis en lumière, si bien qu'on ne voit que sa surface, avec un liseré lumineux et des lignes de balayage. Bleu glace en temps normal, la couleur vire à l'ambre
// puis au rouge quand l'état baisse (couleurs de l'identité, packages/ui/src/styles/tokens.css).
// Aux commandes (cadrage « pose »), le vaisseau est présenté de trois quarts sur un plateau gradué,
// dans la bulle de son bouclier : une coque alvéolée dont chaque face se vide avec son niveau.
// Un rendu est cher à construire : `emprunter` le garde d'un écran à l'autre, modèle compris.
import { echelleActuelle } from './echelle';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { colorer, imagesDe, liberer, type Lisere } from './matieres';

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

// Bouclier : une sphère étirée autour du vaisseau, découpée en faces par le calcul (1, 2 ou 4 faces,
// dans l'ordre du jeu : avant, arrière, gauche, droite ; le nez du modèle est en -z, la droite en +x).
// Les alvéoles d'une face s'éteignent une à une quand son niveau baisse ; un impact fait courir une onde.
const vertexBouclier = /* glsl */ `
  varying vec3 vS;
  varying vec3 vN;
  varying vec3 vV;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vN = normalMatrix * normal;
    vV = mv.xyz;
    vS = position;
    gl_Position = projectionMatrix * mv;
  }`;

const fragmentBouclier = /* glsl */ `
  varying vec3 vS;
  varying vec3 vN;
  varying vec3 vV;
  uniform float uNF;
  uniform float uGain;
  uniform float uLv[4];
  uniform vec4 uImpact[4];
  uniform vec3 uOk;
  uniform vec3 uAttention;
  uniform vec3 uDanger;
  uniform vec3 uEclat;
  const float PI = 3.14159265;
  float h2(vec2 p) { p = fract(p * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
  float onde(vec4 h, vec3 d) {
    float age = h.w;
    if (age < 0.0) return 0.0;
    float an = acos(clamp(dot(d, normalize(h.xyz)), -1.0, 1.0));
    float x = (an - age * 1.25) / .06;
    float x2 = (an - age * .8) / .045;
    return (exp(-x * x) + .5 * exp(-x2 * x2)) * exp(-age * 1.1) * 1.5 + exp(-an * an * 22.0) * exp(-age * 3.5) * 2.4;
  }
  void main() {
    vec3 d = normalize(vS);
    vec3 n = normalize(vN);
    vec3 v = normalize(-vV);
    float fr = pow(1.0 - abs(dot(n, v)), 2.6);
    float az = atan(d.x, -d.z);
    float el = asin(clamp(d.y, -1.0, 1.0));
    float m0 = 0.0, m1 = 0.0, m2 = 0.0, m3 = 0.0;
    float couture = 1.0;
    if (uNF < 1.5) { m0 = 1.0; }
    else if (uNF < 3.0) { m0 = step(d.z, 0.0); m1 = 1.0 - m0; couture = smoothstep(.0, .035, abs(d.z)); }
    else {
      float aa = abs(az);
      m0 = step(aa, PI * .25);
      m1 = step(PI * .75, aa);
      float cote = (1.0 - m0) * (1.0 - m1);
      m2 = cote * step(az, 0.0);
      m3 = cote * step(0.0, az);
      float sa = min(abs(aa - PI * .25), abs(aa - PI * .75));
      couture = smoothstep(.0, .03, sa * cos(el));
    }
    float lv = uLv[0] * m0 + uLv[1] * m1 + uLv[2] * m2 + uLv[3] * m3;
    vec3 col = mix(uDanger, uAttention, smoothstep(.12, .38, lv));
    col = mix(col, uOk, smoothstep(.45, .72, lv));
    // alvéoles
    vec2 p = vec2(az / (2.0 * PI) * 44.0, el / PI * 2.0 * 13.0);
    vec2 r = vec2(1.0, 1.7320508);
    vec2 hh = r * .5;
    vec2 ga = mod(p, r) - hh;
    vec2 gb = mod(p - hh, r) - hh;
    vec2 g = dot(ga, ga) < dot(gb, gb) ? ga : gb;
    vec2 id = p - g;
    float e = .5 - max(abs(g.x), dot(abs(g), normalize(r)));
    float vivante = step(h2(id + 7.0), lv * 1.02 - .01);
    float trait = smoothstep(.07, .02, e);
    float pole = smoothstep(1.45, 1.1, abs(el));
    float a = (trait * (.14 + .5 * fr) + .035 + .3 * fr * fr) * vivante + (trait * (.07 + .12 * fr) + .012) * (1.0 - vivante);
    a *= pole;
    a += fr * fr * (.05 + .1 * lv);
    float hi = onde(uImpact[0], d) + onde(uImpact[1], d) + onde(uImpact[2], d) + onde(uImpact[3], d);
    col = mix(col, uEclat, clamp(hi * .7, 0.0, .9));
    a = a * couture + hi * (.5 + .7 * fr + .6 * a);
    gl_FragColor = vec4(col * a * uGain, 1.0);
  }`;

const SAIN = '#bfe0ff';
const ATTENTION = '#ffc35a';
const DANGER = '#ff6b84';
const GLACIER = '#7fd0ff';

/** Angle de présentation du vaisseau aux commandes : le nez vers la droite et vers nous. */
const POSE = 4.0;
const PLONGEE_POSE = 0.36;

type Cadrage = 'vaisseau' | 'debout' | 'pose';

export interface OptionsModele {
  /** Les maillages dont le nom correspond ne sont pas affichés (cheveux, yeux…). */
  masquer?: RegExp;
  /** `vaisseau` : il tourne, vu d'au-dessus. `debout` : un personnage vu de face, qui se balance d'un quart de tour
   * (les modèles tirés du jeu regardent vers l'arrière de la scène : on les retourne).
   * `pose` : le vaisseau piloté, de trois quarts sur son plateau, dans la bulle de son bouclier. */
  cadrage?: Cadrage;
  /** Trace les arêtes vives d'un modèle nu au-delà de cet angle, en degrés (maillages rigides seulement). */
  aretes?: number;
  /** Garder les couleurs d'un modèle qui n'est pas passé par la préparation (une tenue). */
  couleurs?: boolean;
}

/** Écart minimal entre deux images : 30 par seconde suffisent à ces mouvements lents, et le jeu garde la carte graphique. */
const PERIODE_MS = 30;
/** Au-delà, chercher les arêtes figerait l'interface plus d'un instant. */
const TRIANGLES_ARETES = 60_000;
/** Un rendu que plus aucun écran n'affiche rend sa mémoire après ce délai. */
const OUBLI_MS = 5 * 60_000;

export class Hologramme {
  private rendu: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(30, 1, 0.1, 5000);
  private pivot = new THREE.Group();
  private materiau: THREE.ShaderMaterial;
  private profondeur: THREE.ShaderMaterial;
  private horloge = new THREE.Timer();
  private boucle = 0;
  private derniere = 0;
  /** Quelque chose a changé depuis la dernière image. */
  private sale = true;
  private demande = 0;
  private enCours: { cle: string; fini: Promise<boolean> } | null = null;
  private cle: string | null = null;
  private lisere: Lisere = { uLisere: { value: new THREE.Color(SAIN) }, uForce: { value: 0.22 } };
  private immobile = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  readonly toile = document.createElement('canvas');
  /** L'élément qui affiche le rendu en ce moment. */
  hote: HTMLElement | null = null;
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
  private demi = new THREE.Vector3(1, 1, 1);
  private rayons = new THREE.Vector3(1, 1, 1);
  private bulle: THREE.Group | null = null;
  private matieresBulle: THREE.ShaderMaterial[] = [];
  private plateau: THREE.Group | null = null;
  private niveaux = [1, 1, 1, 1];
  private nombreFaces = 0;
  private impacts: { direction: THREE.Vector3; debut: number }[] = [];
  /** Appelé quand le cadrage change (modèle chargé, fenêtre redimensionnée) : les étiquettes se replacent. */
  surCadrage: (() => void) | null = null;

  constructor() {
    const { toile } = this;
    toile.setAttribute('aria-hidden', 'true');
    toile.style.cssText = 'display:block;width:100%;height:100%';
    this.rendu = new THREE.WebGLRenderer({ canvas: toile, antialias: true, alpha: true });
    this.rendu.toneMapping = THREE.ACESFilmicToneMapping;
    const cle = new THREE.DirectionalLight(0xffffff, 3);
    cle.position.set(3, 6, 5);
    this.scene.add(cle);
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
    this.traits = new THREE.LineBasicMaterial({ color: SAIN, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    this.scene.add(this.pivot);
    this.observateur = new ResizeObserver(() => this.taille());
    this.observateur.observe(toile);
  }

  /** Pose le rendu dans un écran et le met en marche. */
  attacher(hote: HTMLElement) {
    this.hote = hote;
    hote.append(this.toile);
    this.taille();
    if (!this.boucle) this.boucle = requestAnimationFrame(this.tourner);
  }

  /** Retire le rendu de son écran : plus rien ne se dessine, mais le modèle reste prêt. */
  detacher() {
    cancelAnimationFrame(this.boucle);
    this.boucle = 0;
    this.hote = null;
    this.surCadrage = null;
    this.toile.remove();
  }

  private tourner = (instant: number) => {
    this.boucle = requestAnimationFrame(this.tourner);
    if (instant - this.derniere < PERIODE_MS) return;
    // « Réduire les animations » : le modèle reste immobile, de trois quarts, et n'est redessiné que s'il change.
    const { immobile } = this;
    if (immobile && !this.sale) return;
    this.derniere = instant;
    this.sale = false;
    this.horloge.update();
    // De retour après une pause, le mouvement reprend où il en était.
    const dt = Math.min(this.horloge.getDelta(), 0.1);
    const t = this.horloge.getElapsed();
    this.materiau.uniforms.uTemps.value = immobile ? 0 : t;
    // l'élan retombe en une seconde environ, la taille rejoint sa cible en douceur
    this.elanRestant *= Math.exp(-dt * 3.2);
    this.angle += (this.vitesse + this.elanRestant) * dt;
    const k = immobile ? 1 : 1 - Math.exp(-dt * 6);
    this.pivot.scale.setScalar(this.pivot.scale.x + (this.echelleVoulue - this.pivot.scale.x) * k);
    if (this.cadrage === 'debout') this.pivot.rotation.y = Math.PI + (immobile ? 0.45 : Math.sin(t * this.vitesse) * 0.75);
    else if (this.cadrage === 'pose') this.pivot.rotation.y = POSE + (immobile ? 0 : Math.sin(t * 0.21) * 0.045);
    else this.pivot.rotation.y = immobile ? 0.6 : this.angle;
    if (this.matieresBulle.length) {
      // les quatre derniers impacts, avec leur âge en secondes (-1 = aucun)
      this.impacts = this.impacts.filter((i) => t - i.debut < 3).slice(-4);
      for (const m of this.matieresBulle) {
        const u = m.uniforms.uImpact.value as THREE.Vector4[];
        u.forEach((v4, i) => {
          const imp = this.impacts[i];
          if (imp) v4.set(imp.direction.x, imp.direction.y, imp.direction.z, immobile ? 9 : t - imp.debut);
          else v4.set(0, 1, 0, -1);
        });
      }
    }
    if (!immobile) this.animation?.update(dt * 0.5);
    this.rendu.render(this.scene, this.camera);
  };

  private taille() {
    const l = this.toile.clientWidth, h = this.toile.clientHeight;
    if (!l || !h) return;
    this.sale = true;
    // l'interface agrandie étire la toile : on dessine plus fin pour rester net
    this.rendu.setPixelRatio(Math.min(window.devicePixelRatio * echelleActuelle(), 2));
    this.rendu.setSize(l, h, false);
    this.camera.aspect = l / h;
    this.camera.updateProjectionMatrix();
    this.placerCamera();
    this.surCadrage?.();
  }

  private vider() {
    this.animation?.stopAllAction();
    this.animation = null;
    this.plateau?.traverse((o) => ((o as THREE.LineSegments).material as THREE.Material | undefined)?.dispose?.());
    liberer(this.pivot);
    this.cle = null;
    this.pivot.clear();
    this.pivot.scale.setScalar(1);
    this.echelleVoulue = 1;
    for (const m of this.matieresBulle) m.dispose();
    this.matieresBulle = [];
    this.bulle = null;
    this.plateau = null;
    this.impacts = [];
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

  private cadrer(modele: THREE.Object3D, cadrage: Cadrage, { centre, dim } = boiteRobuste(modele, cadrage === 'debout' ? 0 : 0.01)) {
    modele.position.sub(centre);
    this.pivot.add(modele);
    this.materiau.uniforms.uEchelle.value = Math.max(dim.y, 0.01);
    this.cadrage = cadrage;
    // Le modèle tourne : sa largeur à l'écran peut atteindre sa plus grande dimension au sol.
    this.demiLargeur = Math.max(dim.x, dim.z) / 2;
    this.demiHauteur = dim.y / 2;
    this.demi.set(dim.x / 2, dim.y / 2, dim.z / 2);
    if (cadrage === 'pose') {
      // la bulle laisse de l'air autour de la coque ; elle n'est jamais plus plate qu'un tiers de sa longueur
      const long = Math.max(dim.x, dim.z) / 2;
      this.rayons.set(dim.x / 2 * 1.2 + long * 0.1, Math.max(dim.y / 2 * 1.45, long * 0.36), dim.z / 2 * 1.2 + long * 0.1);
      this.poserPlateau();
      this.poserBulle();
    }
    this.placerCamera();
    this.surCadrage?.();
  }

  /** Le plateau gradué sous le vaisseau : une ellipse au sol, un repère tous les 10°, le nez marqué en clair. */
  private poserPlateau() {
    const { x: rx, z: rz } = this.rayons;
    const y = -this.demi.y * 1.08;
    const cercle: number[] = [], reperes: number[] = [], nez: number[] = [];
    const N = 96;
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2, b = ((i + 1) / N) * Math.PI * 2;
      cercle.push(rx * Math.sin(a), y, -rz * Math.cos(a), rx * Math.sin(b), y, -rz * Math.cos(b));
    }
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * Math.PI * 2, k = i % 3 === 0 ? 1.07 : 1.035;
      (i === 0 ? nez : reperes).push(rx * Math.sin(a), y, -rz * Math.cos(a), rx * k * Math.sin(a), y, -rz * k * Math.cos(a));
    }
    const lignes = (points: number[], couleur: string, opacite: number) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
      const l = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: couleur, transparent: true, opacity: opacite, depthWrite: false, toneMapped: false }));
      l.renderOrder = 2;
      return l;
    };
    this.plateau = new THREE.Group();
    this.plateau.add(lignes(cercle, GLACIER, 0.22), lignes(reperes, GLACIER, 0.34), lignes(nez, '#eaf2ff', 0.9));
    this.pivot.add(this.plateau);
  }

  /** La bulle du bouclier : dessinée deux fois, le fond atténué puis la face tournée vers nous. */
  private poserBulle() {
    const geometrie = new THREE.SphereGeometry(1, 72, 36);
    const matiere = (cote: THREE.Side, gain: number) => new THREE.ShaderMaterial({
      vertexShader: vertexBouclier,
      fragmentShader: fragmentBouclier,
      uniforms: {
        uNF: { value: this.nombreFaces }, uGain: { value: gain }, uLv: { value: this.niveaux },
        uImpact: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, 1, 0, -1)) },
        uOk: { value: new THREE.Color(GLACIER) }, uAttention: { value: new THREE.Color(ATTENTION) },
        uDanger: { value: new THREE.Color(DANGER) }, uEclat: { value: new THREE.Color('#ffffff') },
      },
      transparent: true,
      depthWrite: false,
      // La lumière s'ajoute au vaisseau comme au fond de l'écran : la transparence de la toile ne bouge pas.
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
      blendSrcAlpha: THREE.ZeroFactor,
      blendDstAlpha: THREE.OneFactor,
      side: cote,
    });
    this.matieresBulle = [matiere(THREE.BackSide, 0.22), matiere(THREE.FrontSide, 0.8)];
    this.bulle = new THREE.Group();
    this.matieresBulle.forEach((m, i) => {
      const coque = new THREE.Mesh(geometrie, m);
      coque.renderOrder = 3 + i;
      this.bulle!.add(coque);
    });
    this.bulle.scale.copy(this.rayons);
    this.bulle.visible = this.nombreFaces > 0;
    this.pivot.add(this.bulle);
  }

  /** Niveaux du bouclier, face par face (ordre du jeu), de 0 à 1. `null` ou liste vide : pas de bouclier.
   *  Une face qui perd plus de 4 % d'un coup reçoit une onde d'impact. */
  bouclier(faces: number[] | null) {
    const f = faces ?? [];
    this.sale = true;
    const avant = this.nombreFaces === f.length ? [...this.niveaux] : null;
    this.nombreFaces = f.length;
    for (let i = 0; i < 4; i++) this.niveaux[i] = f[i] ?? f[0] ?? 0;
    for (const m of this.matieresBulle) m.uniforms.uNF.value = f.length;
    if (this.bulle) this.bulle.visible = f.length > 0;
    if (avant) f.forEach((niveau, i) => { if (avant[i] - niveau > 0.04) this.impact(i); });
  }

  /** Fait courir une onde sur une face du bouclier. */
  impact(face: number) {
    const n = this.nombreFaces;
    const direction = n >= 4 ? [new THREE.Vector3(0, 0.25, -1), new THREE.Vector3(0, 0.25, 1), new THREE.Vector3(-1, 0.25, 0), new THREE.Vector3(1, 0.25, 0)][face]
      : n >= 2 ? [new THREE.Vector3(0, 0.3, -1), new THREE.Vector3(0, 0.3, 1)][face]
      : new THREE.Vector3(0.4, 0.5, -0.8);
    if (direction) this.impacts.push({ direction: direction.normalize(), debut: this.horloge.getElapsed() });
  }

  /** Où tombent à l'écran les faces du bouclier (avant, arrière, gauche, droite), en pixels de la toile,
   *  vaisseau au repos. Sert à poser les étiquettes et leurs traits de rappel. */
  ancres(): { x: number; y: number }[] {
    if (this.cadrage !== 'pose') return [];
    const l = this.toile.clientWidth || 1, h = this.toile.clientHeight || 1;
    const { x: rx, y: ry, z: rz } = this.rayons;
    const points = [new THREE.Vector3(0, ry * 0.15, -rz), new THREE.Vector3(0, ry * 0.15, rz), new THREE.Vector3(-rx, ry * 0.15, 0), new THREE.Vector3(rx, ry * 0.15, 0)];
    const repos = new THREE.Matrix4().makeRotationY(POSE);
    this.camera.updateMatrixWorld();
    return points.map((p) => {
      const q = p.applyMatrix4(repos).multiplyScalar(this.pivot.scale.x || 1).project(this.camera);
      return { x: (q.x * 0.5 + 0.5) * l, y: (0.5 - q.y * 0.5) * h };
    });
  }

  /** Recule la caméra jusqu'à ce que le modèle tienne en largeur comme en hauteur. */
  private placerCamera() {
    const tan = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    if (this.cadrage === 'pose') {
      // la bulle entière doit tenir : sa largeur vue de trois quarts, sa hauteur vue d'au-dessus
      const { x: rx, y: ry, z: rz } = this.rayons;
      const c = Math.cos(POSE), s = Math.sin(POSE);
      const large = Math.hypot(rx * c, rz * s) * 1.08;
      const profond = Math.hypot(rx * s, rz * c);
      const haut = ry * Math.cos(PLONGEE_POSE) + profond * Math.sin(PLONGEE_POSE);
      const d = Math.max(haut / tan, large / (tan * this.camera.aspect)) * 1.04 + profond * 0.55;
      if (!(d > 0)) return;
      this.camera.position.set(0, d * Math.sin(PLONGEE_POSE), d * Math.cos(PLONGEE_POSE));
      this.camera.near = d / 100;
      this.camera.far = d * 10;
      this.camera.lookAt(0, -ry * 0.06, 0);
      this.camera.updateProjectionMatrix();
      return;
    }
    const marge = this.cadrage === 'debout' ? 1.12 : 1.14;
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

  /** Affiche un .glb du jeu. `cle` le désigne : s'il est déjà là, rien n'est relu. Rend faux si un autre
   *  modèle a été demandé entre-temps. Un personnage garde la pose de sa première animation, jouée au ralenti. */
  charger(cle: string, lire: () => Promise<ArrayBuffer>, options: OptionsModele = {}): Promise<boolean> {
    if (this.enCours?.cle === cle) return this.enCours.fini;
    const demande = ++this.demande;
    this.enCours = null;
    if (this.cle === cle) { this.surCadrage?.(); return Promise.resolve(true); }
    const fini = this.ouvrir(cle, lire, options, demande).finally(() => { if (this.demande === demande) this.enCours = null; });
    this.enCours = { cle, fini };
    return fini;
  }

  private async ouvrir(cle: string, lire: () => Promise<ArrayBuffer>, options: OptionsModele, demande: number) {
    const gltf = await new GLTFLoader().parseAsync(await lire(), '');
    const modele = gltf.scene;
    const boite = gltf.asset.extras?.boite as { centre: number[]; dim: number[] } | undefined;
    // Une tenue préparée a ses vraies textures : on montre aussi le visage et les cheveux.
    const habille = !!gltf.asset.extras?.habille;
    const couleurs = !!boite || habille || !!options.couleurs;
    if (couleurs) {
      if (!this.scene.environment) {
        const reflets = new THREE.PMREMGenerator(this.rendu);
        this.scene.environment = reflets.fromScene(new RoomEnvironment(), 0.04).texture;
        reflets.dispose();
      }
      colorer(modele, this.lisere, habille ? undefined : options.masquer);
      if (demande === this.demande) await this.preparer(modele, demande);
    }
    if (demande !== this.demande) { liberer(modele); return false; }
    this.vider();
    if (!couleurs) {
      this.habiller(modele, options.masquer);
      if (options.aretes) this.tracerAretes(modele, options.aretes);
    }
    if (gltf.animations.length) {
      this.animation = new THREE.AnimationMixer(modele);
      this.animation.clipAction(gltf.animations[0]).play();
      this.animation.update(0);
      modele.updateMatrixWorld(true);
    }
    // Une tenue est plus claire et plus près qu'une coque : elle demande moins de lumière.
    this.rendu.toneMappingExposure = boite ? 1.8 : 0.7;
    this.cadrer(modele, options.cadrage ?? (habille ? 'debout' : 'vaisseau'), boite && { centre: new THREE.Vector3(...boite.centre), dim: new THREE.Vector3(...boite.dim) });
    // Devant une coque peinte, la bulle se fait discrète : on doit voir le vaisseau.
    if (boite && this.matieresBulle[1]) this.matieresBulle[1].uniforms.uGain.value = 0.4;
    this.cle = cle;
    this.sale = true;
    return true;
  }

  /** Compile les matières et envoie les images à la carte graphique par petits paquets, avant de montrer le modèle. */
  private async preparer(modele: THREE.Object3D, demande: number) {
    await this.rendu.compileAsync(modele, this.camera, this.scene);
    let debut = performance.now();
    for (const image of imagesDe(modele)) {
      if (demande !== this.demande) return;
      this.rendu.initTexture(image);
      if (performance.now() - debut > 8) {
        await new Promise((suite) => setTimeout(suite));
        debut = performance.now();
      }
    }
  }

  /** Ajoute les arêtes où deux faces font un angle de plus de `seuil` degrés. */
  private tracerAretes(objet: THREE.Object3D, seuil: number) {
    const maillages: THREE.Mesh[] = [];
    objet.traverse((o) => {
      const m = o as THREE.Mesh;
      // un maillage articulé se déforme : ses arêtes ne suivraient pas
      if (m.isMesh && m.material === this.materiau && !(m as THREE.SkinnedMesh).isSkinnedMesh) maillages.push(m);
    });
    const triangles = maillages.reduce((n, m) => n + (m.geometry.index?.count ?? m.geometry.attributes.position.count) / 3, 0);
    if (triangles > TRIANGLES_ARETES) return;
    for (const m of maillages) {
      const lignes = new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry, seuil), this.traits);
      lignes.renderOrder = 2;
      m.add(lignes);
    }
  }

  /** Affiche un objet construit par l'app. `aretes` : trace aussi ses arêtes vives (objet à facettes). */
  montrer(cle: string, construire: () => THREE.Object3D, aretes = false) {
    if (this.cle === cle) return;
    const objet = construire();
    this.demande++;
    this.enCours = null;
    this.vider();
    this.habiller(objet);
    if (aretes) this.tracerAretes(objet, 16);
    this.cadrer(objet, 'vaisseau');
    this.cle = cle;
    this.sale = true;
  }

  /** Taille de l'objet à l'écran, 1 = plein cadre. Le changement se fait en douceur. */
  echelle(k: number) {
    this.echelleVoulue = k;
    this.sale = true;
  }

  /** Donne un coup d'élan à la rotation : elle s'emballe puis se cale (changement de verdict, de vaisseau). */
  elan(force = 4) {
    this.elanRestant = force;
  }

  /** Remplissage de la surface, de 0 (liseré seul) à 1 (plein). */
  corps(valeur: number) {
    this.materiau.uniforms.uCorps.value = valeur;
    this.sale = true;
  }

  /** Vitesse de rotation, en radians par seconde. */
  rotation(vitesse: number) {
    this.vitesse = vitesse;
  }

  /** État de 0 à 1 (coque, santé) : bleu glace, puis ambre sous 60 %, rouge sous 30 %. */
  etat(niveau: number | null) {
    const sain = niveau == null || niveau > 0.6;
    this.couleur(sain ? SAIN : niveau > 0.3 ? ATTENTION : DANGER);
    // Sain, le liseré détache à peine le modèle du fond ; abîmé, il doit se voir.
    this.lisere.uForce.value = sain ? 0.22 : 1.1;
  }

  couleur(c: string) {
    this.materiau.uniforms.uCouleur.value.set(c);
    this.traits.color.set(c);
    this.lisere.uLisere.value.set(c);
    this.sale = true;
  }

  detruire() {
    this.demande++;
    this.detacher();
    this.observateur.disconnect();
    this.vider();
    this.materiau.dispose();
    this.profondeur.dispose();
    this.traits.dispose();
    this.scene.environment?.dispose();
    this.rendu.dispose();
  }
}

const gardes = new Map<string, { rendu: Hologramme; oubli?: ReturnType<typeof setTimeout> }>();

/** Prend le rendu de cet usage (« vaisseau », « pied »…) et le pose dans `hote`. Au retour sur un écran, on
 *  retrouve le même, modèle compris. Un écran qui s'ouvre avant que le précédent se ferme le lui prend. */
export function emprunter(usage: string, hote: HTMLElement): { rendu: Hologramme; rendre: () => void } {
  let garde = gardes.get(usage);
  if (!garde) gardes.set(usage, (garde = { rendu: new Hologramme() }));
  const g = garde;
  clearTimeout(g.oubli);
  if (g.rendu.hote) g.rendu.detacher();
  g.rendu.attacher(hote);
  return {
    rendu: g.rendu,
    rendre: () => {
      if (g.rendu.hote !== hote) return;
      g.rendu.detacher();
      g.oubli = setTimeout(() => { gardes.delete(usage); g.rendu.detruire(); }, OUBLI_MS);
    },
  };
}

/** Boîte des sommets sur chaque axe, sans la part `ecart` de chaque bout : ignore les pièces isolées loin du modèle.
 *  Un personnage est mesuré en entier, sinon le haut de sa tête sort du cadre. */
function boiteRobuste(modele: THREE.Object3D, ecart: number) {
  modele.updateMatrixWorld(true);
  const xs: number[] = [], ys: number[] = [], zs: number[] = [];
  const v = new THREE.Vector3();
  modele.traverse((o) => {
    const m = o as THREE.Mesh;
    const pos = m.isMesh && m.visible ? m.geometry.attributes.position : null;
    if (!pos) return;
    const pas = Math.max(1, Math.floor(pos.count / 300));
    for (let i = 0; i < pos.count; i += pas) {
      // un maillage articulé est mesuré dans sa pose, pas bras écartés
      m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld);
      xs.push(v.x); ys.push(v.y); zs.push(v.z);
    }
  });
  const borne = (t: number[]) => {
    t.sort((a, b) => a - b);
    return [t[Math.floor(t.length * ecart)] ?? 0, t[Math.ceil(t.length * (1 - ecart)) - 1] ?? 0];
  };
  const [x0, x1] = borne(xs), [y0, y1] = borne(ys), [z0, z1] = borne(zs);
  return { centre: new THREE.Vector3((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), dim: new THREE.Vector3(x1 - x0, y1 - y0, z1 - z0) };
}

/** Version du rendu attendue dans l'index (hologrammes.rs) : 2 = vraies couleurs. */
export const RENDU = 2;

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
