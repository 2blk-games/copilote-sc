<script lang="ts">
  // Un SOL-R en volume (three.js), qu'on tourne à la souris. Le modèle n'est pas dans l'app : tant que
  // le joueur ne l'a pas téléchargé, cette place l'invite à le faire (ADR 0015). Une fois là, chaque
  // commande a son repère sur le modèle ; le stick se tourne tout seul pour montrer la commande choisie
  // quand elle est de l'autre côté (gâchettes). Le rendu ne tourne que quand quelque chose bouge.
  import { untrack } from 'svelte';
  import * as THREE from 'three';
  import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
  import type { Cote } from '@copilote/commandes';
  import { ecran, SOLR2 } from './etat.svelte';
  import { echelleActuelle } from '../lib/echelle';
  import { modele } from './modele.svelte';
  import { pointDe, vueDe } from './modele3d';

  export interface Point { x: number; y: number; cache: boolean }
  let { cote, onprojeter }: { cote: Cote; onprojeter: (points: Map<string, Point>) => void } = $props();

  let hote = $state<HTMLDivElement>();
  let toile = $state<HTMLCanvasElement>();
  let saisi = $state(false);

  /** Rayon (px) autour d'un repère où la souris le prend. */
  const PRISE = 22;
  /** Écart (unités du modèle, 1 ≈ 19 cm) au-delà duquel un repère est dit caché par une autre pièce. */
  const TOLERANCE = 0.06;

  // Écrit la distance à la caméra de chaque point du modèle sur deux octets : c'est ce qui dit, sans
  // lancer de rayon sur un demi-million de triangles, si un repère est caché par une autre pièce.
  const VERS_DISTANCE = `varying float vDistance; void main() { vec4 v = modelViewMatrix * vec4(position, 1.0); vDistance = -v.z; gl_Position = projectionMatrix * v; }`;
  const EN_COULEUR = `varying float vDistance; uniform float proche; uniform float loin;
    void main() { float d = clamp((vDistance - proche) / (loin - proche), 0.0, 1.0) * 255.0; gl_FragColor = vec4(floor(d) / 255.0, fract(d), 0.0, 1.0); }`;

  function monter(hote: HTMLDivElement, toile: HTMLCanvasElement) {
    // Vue de repos : depuis le siège du pilote, un peu au-dessus, de trois quarts vers l'intérieur.
    const REPOS = { azimut: cote === 'G' ? 0.42 : -0.42, hauteur: 0.44 };
    let rendu: THREE.WebGLRenderer;
    try {
      rendu = new THREE.WebGLRenderer({ canvas: toile, antialias: true, alpha: true });
    } catch {
      return; // pas de WebGL : les étiquettes restent utilisables sans le dessin
    }
    rendu.toneMapping = THREE.ACESFilmicToneMapping;

    const scene = new THREE.Scene();
    const reflets = new THREE.PMREMGenerator(rendu);
    scene.environment = reflets.fromScene(new RoomEnvironment(), 0.04).texture;
    const cle = new THREE.DirectionalLight(0xffffff, 2);
    cle.position.set(3, 6, 5);
    scene.add(cle);

    const stick = modele.copie(cote);
    scene.add(stick.racine);
    stick.racine.updateMatrixWorld(true);

    // Ombre de contact sous le socle.
    const tache = document.createElement('canvas');
    tache.width = tache.height = 128;
    const c2 = tache.getContext('2d')!;
    const degrade = c2.createRadialGradient(64, 64, 30, 64, 64, 64);
    degrade.addColorStop(0, 'rgba(0,0,0,0.7)');
    degrade.addColorStop(1, 'rgba(0,0,0,0)');
    c2.fillStyle = degrade;
    c2.fillRect(0, 0, 128, 128);
    const texture = new THREE.CanvasTexture(tache);
    const ombre = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 2.1), new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false }));
    ombre.rotation.x = -Math.PI / 2;
    ombre.position.y = -0.96;
    scene.add(ombre);

    const camera = new THREE.PerspectiveCamera(24, 1, 1, 16);
    const cible = new THREE.Vector3(0, -0.07, 0);
    const vue = { ...REPOS };
    const but = { ...REPOS };
    let largeur = 1, hauteur = 1, image = 0;

    const distances = new THREE.WebGLRenderTarget(1, 1);
    const enDistance = new THREE.ShaderMaterial({ vertexShader: VERS_DISTANCE, fragmentShader: EN_COULEUR, side: THREE.DoubleSide, uniforms: { proche: { value: camera.near }, loin: { value: camera.far } } });
    let tampon = new Uint8Array(4);
    const reperes = SOLR2.flatMap((c) => { const p = pointDe(cote, c.id); return p ? [{ id: c.id, lieu: new THREE.Vector3(...p) }] : []; });
    const v = new THREE.Vector3();
    let points = new Map<string, Point>();

    function placer() {
      // Distance qui fait tenir le stick entier (1,9 de haut, socle de 1,4 de côté) dans la toile.
      const demi = Math.tan((camera.fov * Math.PI) / 360);
      const d = Math.max(1.12 / demi, 0.93 / (demi * camera.aspect));
      camera.position.set(cible.x + d * Math.sin(vue.azimut) * Math.cos(vue.hauteur), cible.y + d * Math.sin(vue.hauteur), cible.z + d * Math.cos(vue.azimut) * Math.cos(vue.hauteur));
      camera.lookAt(cible);
      camera.updateMatrixWorld();
    }
    function projeter() {
      const l = distances.width, h = distances.height;
      ombre.visible = false;
      scene.overrideMaterial = enDistance;
      rendu.setRenderTarget(distances);
      rendu.setClearColor(0xffff00, 1);
      rendu.render(scene, camera);
      rendu.readRenderTargetPixels(distances, 0, 0, l, h, tampon);
      rendu.setRenderTarget(null);
      rendu.setClearColor(0x000000, 0);
      scene.overrideMaterial = null;
      ombre.visible = true;
      const lue = (x: number, y: number) => {
        const i = (Math.min(h - 1, Math.max(0, y)) * l + Math.min(l - 1, Math.max(0, x))) * 4;
        return camera.near + ((tampon[i] + tampon[i + 1] / 255) / 255) * (camera.far - camera.near);
      };
      points = new Map<string, Point>();
      for (const r of reperes) {
        const distance = -v.copy(r.lieu).applyMatrix4(camera.matrixWorldInverse).z;
        v.copy(r.lieu).project(camera);
        // La surface la plus lointaine autour du point : un repère au bord d'une pièce n'est pas dit caché à tort.
        const x = Math.floor(((v.x + 1) / 2) * l), y = Math.floor(((v.y + 1) / 2) * h);
        let fond = 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) fond = Math.max(fond, lue(x + dx, y + dy));
        points.set(r.id, { x: ((v.x + 1) / 2) * largeur, y: ((1 - v.y) / 2) * hauteur, cache: fond < distance - TOLERANCE });
      }
      onprojeter(points);
    }
    function dessiner() {
      image = 0;
      // La vue glisse vers son but ; tant qu'elle n'y est pas, on redemande une image.
      const da = but.azimut - vue.azimut, dh = but.hauteur - vue.hauteur;
      const calme = matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (Math.abs(da) + Math.abs(dh) > 0.002 && !calme && !saisi) {
        vue.azimut += da * 0.16;
        vue.hauteur += dh * 0.16;
        demander();
      } else if (!saisi) {
        vue.azimut = but.azimut;
        vue.hauteur = but.hauteur;
      }
      placer();
      projeter();
      rendu.render(scene, camera);
    }
    const demander = () => { image ||= requestAnimationFrame(dessiner); };
    const viser = (angle: number | null) => { but.azimut = angle ?? REPOS.azimut; but.hauteur = angle == null ? REPOS.hauteur : 0.12; demander(); };

    const tailles = new ResizeObserver(() => {
      largeur = hote.clientWidth;
      hauteur = hote.clientHeight;
      if (!largeur || !hauteur) return;
      rendu.setPixelRatio(Math.min(devicePixelRatio * echelleActuelle(), 3));
      rendu.setSize(largeur, hauteur, false);
      const l = Math.max(32, Math.round(largeur / 3)), h = Math.max(32, Math.round(hauteur / 3));
      distances.setSize(l, h);
      tampon = new Uint8Array(l * h * 4);
      camera.aspect = largeur / hauteur;
      camera.updateProjectionMatrix();
      demander();
    });
    tailles.observe(hote);

    // Souris : survol et clic sur un repère, glisser pour tourner, double clic pour revenir de face.
    let depart: { x: number; y: number; azimut: number; hauteur: number; bouge: boolean } | null = null;
    function sous(ev: PointerEvent): string | null {
      const r = toile.getBoundingClientRect();
      const x = ((ev.clientX - r.left) / r.width) * largeur, y = ((ev.clientY - r.top) / r.height) * hauteur;
      let pris: string | null = null, pres = PRISE;
      for (const [id, p] of points) {
        const d = Math.hypot(p.x - x, p.y - y);
        if (!p.cache && d < pres) { pris = id; pres = d; }
      }
      return pris;
    }
    const bas = (ev: PointerEvent) => {
      depart = { x: ev.clientX, y: ev.clientY, azimut: vue.azimut, hauteur: vue.hauteur, bouge: false };
      toile.setPointerCapture(ev.pointerId);
    };
    const bouge = (ev: PointerEvent) => {
      if (depart) {
        const dx = ev.clientX - depart.x, dy = ev.clientY - depart.y;
        if (!depart.bouge && Math.hypot(dx, dy) < 5) return;
        depart.bouge = saisi = true;
        vue.azimut = but.azimut = depart.azimut - dx * 0.011;
        vue.hauteur = but.hauteur = Math.min(1.35, Math.max(-0.1, depart.hauteur + dy * 0.008));
        demander();
        return;
      }
      const id = sous(ev);
      const deja = ecran.survol?.cote === cote ? ecran.survol.controle : null;
      if (id !== deja) ecran.survol = id ? { cote, controle: id } : null;
    };
    const haut = (ev: PointerEvent) => {
      const etait = depart;
      depart = null;
      saisi = false;
      if (!etait || etait.bouge) return;
      const id = sous(ev);
      if (id) ecran.selection = ecran.selection?.cote === cote && ecran.selection.controle === id ? null : { cote, controle: id };
    };
    const sorti = () => { if (ecran.survol?.cote === cote) ecran.survol = null; };
    const retour = () => viser(null);
    toile.addEventListener('pointerdown', bas);
    toile.addEventListener('pointermove', bouge);
    toile.addEventListener('pointerup', haut);
    toile.addEventListener('pointerleave', sorti);
    toile.addEventListener('dblclick', retour);

    // La commande choisie fait tourner le stick quand elle ne se voit pas de face.
    const arret = $effect.root(() => {
      $effect(() => {
        const s = ecran.selection;
        viser(s?.cote === cote ? vueDe(cote, s.controle) : null);
      });
    });

    return () => {
      arret();
      tailles.disconnect();
      cancelAnimationFrame(image);
      toile.removeEventListener('pointerdown', bas);
      toile.removeEventListener('pointermove', bouge);
      toile.removeEventListener('pointerup', haut);
      toile.removeEventListener('pointerleave', sorti);
      toile.removeEventListener('dblclick', retour);
      stick.liberer();
      texture.dispose();
      ombre.geometry.dispose();
      (ombre.material as THREE.Material).dispose();
      enDistance.dispose();
      distances.dispose();
      scene.environment?.dispose();
      reflets.dispose();
      rendu.dispose();
    };
  }

  $effect(() => { untrack(() => void modele.verifier()); });
  $effect(() => {
    const h = hote, t = toile;
    if (modele.etat !== 'pret' || !h || !t) {
      untrack(() => onprojeter(new Map()));
      return;
    }
    return untrack(() => monter(h, t));
  });

  /** Avec les deux sticks à l'écran, l'invitation n'est écrite qu'une fois, à gauche. */
  const second = $derived(cote === 'D' && ecran.sticks === 'deux');
  const nom = $derived(cote === 'G' ? 'gauche' : 'droit');
</script>

<div class={['hote', { saisi, vise: ecran.survol?.cote === cote, pret: modele.etat === 'pret' }]} bind:this={hote}>
  <canvas bind:this={toile} aria-label={`Stick ${nom} en 3D : glisse pour le tourner, clique une commande`}></canvas>
  {#if modele.etat === 'telechargement' || modele.etat === 'ouverture'}
    <p class="attente" role="status">{modele.etat === 'telechargement' ? 'Téléchargement du modèle (20 Mo)…' : 'Ouverture du modèle…'}</p>
  {:else if modele.etat === 'absent' || modele.etat === 'erreur'}
    {#if second && modele.etat === 'absent'}
      <p class="attente">Le stick droit s'affichera ici, avec le même modèle.</p>
    {:else}
      <div class="invite">
        <h3>Tes sticks en 3D</h3>
        <p>Le modèle du SOL-R vient de l'app gratuite HOTAS Uplink, de DeltaWerks. Sa licence ne permet pas de le livrer avec le Copilote : un clic le télécharge une fois depuis sa page GitHub (20 Mo) et le garde sur ce PC.</p>
        {#if modele.etat === 'erreur'}<p class="echec" role="alert">{modele.erreur}</p>{/if}
        <button type="button" class="principal" onclick={() => modele.telecharger()}>{modele.etat === 'erreur' ? 'Réessayer' : 'Télécharger le modèle'}</button>
        <p class="sans">Sans le modèle, les étiquettes de chaque côté marchent quand même.</p>
      </div>
    {/if}
  {/if}
</div>

<style>
  .hote { position: relative; width: 100%; height: 100%; display: grid; place-items: center; }
  .hote.pret { cursor: grab; }
  .hote.pret.vise { cursor: pointer; }
  .hote.pret.saisi { cursor: grabbing; }
  canvas { position: absolute; inset: 0; display: block; width: 100%; height: 100%; touch-action: none; }
  .hote:not(.pret) canvas { visibility: hidden; }
  .attente { position: relative; margin: 0; max-width: 24ch; text-align: center; font-size: var(--t-legende); color: var(--c-texte-discret); }
  .invite { position: relative; box-sizing: border-box; display: flex; flex-direction: column; align-items: center; gap: var(--e-2); max-width: min(34ch, 100%); padding: var(--e-3); text-align: center;
    border-radius: var(--r-grand); box-shadow: inset 0 0 0 1px var(--c-trait); background: var(--plaque); }
  .invite h3 { margin: 0; font-size: var(--t-corps); font-weight: 650; color: var(--c-texte-fort); }
  .invite p { margin: 0; font-size: var(--t-legende); line-height: 1.45; color: var(--c-texte-doux); }
  .invite .echec { color: var(--c-danger-texte, var(--c-texte-fort)); }
  .invite .sans { font-size: var(--t-mini); color: var(--c-texte-discret); }
</style>
