<script lang="ts">
  // Un SOL-R 2 en volume (three.js), qu'on tourne à la souris. Chaque commande est une pièce cliquable
  // qui s'allume selon son état ; le stick se tourne tout seul pour montrer la commande choisie quand
  // elle est de l'autre côté (gâchettes). Le rendu ne tourne que quand quelque chose bouge.
  import { onMount } from 'svelte';
  import * as THREE from 'three';
  import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
  import type { Controle, Cote } from '@copilote/commandes';
  import { ecran, SOLR2 } from './etat.svelte';
  import { echelleActuelle } from '../lib/echelle';
  import { construireStick, eclairer, type Eclat, type Piece } from './modele3d';

  export interface Point { x: number; y: number; cache: boolean }
  let { cote, onprojeter }: { cote: Cote; onprojeter: (points: Map<string, Point>) => void } = $props();

  let hote = $state<HTMLDivElement>();
  let toile = $state<HTMLCanvasElement>();
  let saisi = $state(false);
  let demander = () => {};
  let viser = (_angle: number | null) => {};

  // Vue de repos : depuis le siège du pilote, un peu au-dessus, de trois quarts vers l'intérieur.
  const controle = (id: string) => SOLR2.find((c) => c.id === id) as Controle;

  function etatDe(c: Controle): Eclat {
    const ici = (s: typeof ecran.selection) => s?.cote === cote && s.controle === c.id;
    if (ici(ecran.selection)) return 'choisi';
    if (ecran.trouve(cote, c)) return 'trouve';
    if (ici(ecran.survol)) return 'survol';
    const parties = ecran.parties(cote, c);
    if (parties.some((p) => !!ecran.fonction(cote, c, p)?.modes.length)) return 'fonction';
    return parties.some((p) => ecran.affectations(cote, c, p).some((a) => ecran.dansContexte(a))) ? 'repos' : 'libre';
  }

  onMount(() => {
    if (!hote || !toile) return;
    const REPOS = { azimut: cote === 'G' ? 0.42 : -0.42, hauteur: 0.44 };
    let rendu: THREE.WebGLRenderer;
    try {
      rendu = new THREE.WebGLRenderer({ canvas: toile, antialias: true, alpha: true });
    } catch {
      return; // pas de WebGL : les étiquettes restent utilisables sans le dessin
    }
    rendu.toneMapping = THREE.ACESFilmicToneMapping;
    rendu.toneMappingExposure = 1.05;

    const scene = new THREE.Scene();
    const reflets = new THREE.PMREMGenerator(rendu);
    const salle = new RoomEnvironment();
    scene.environment = reflets.fromScene(salle, 0.04).texture;
    scene.environmentIntensity = 0.55;
    const cle = new THREE.DirectionalLight(0xffffff, 1.7);
    cle.position.set(14, 40, 30);
    const contre = new THREE.DirectionalLight(0x7fd0ff, 1.5);
    contre.position.set(-26, 16, -30);
    scene.add(cle, contre);

    const stick = construireStick(cote);
    scene.add(stick.racine);
    // Ombre de contact sous le socle.
    const tache = document.createElement('canvas');
    tache.width = tache.height = 128;
    const c2 = tache.getContext('2d')!;
    const degrade = c2.createRadialGradient(64, 64, 8, 64, 64, 64);
    degrade.addColorStop(0, 'rgba(0,0,0,0.6)');
    degrade.addColorStop(1, 'rgba(0,0,0,0)');
    c2.fillStyle = degrade;
    c2.fillRect(0, 0, 128, 128);
    const texture = new THREE.CanvasTexture(tache);
    const ombre = new THREE.Mesh(new THREE.PlaneGeometry(46, 38), new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false }));
    ombre.rotation.x = -Math.PI / 2;
    ombre.position.y = -5.6;
    scene.add(ombre);

    const camera = new THREE.PerspectiveCamera(24, 1, 1, 400);
    const cible = new THREE.Vector3(0, 9.4, 0);
    const vue = { ...REPOS };
    const but = { ...REPOS };
    let largeur = 1, hauteur = 1, image = 0;

    const rayon = new THREE.Raycaster();
    const monde = new THREE.Vector3();
    const direction = new THREE.Vector3();

    function placer() {
      // Distance qui fait tenir le stick entier (socle de 27 cm, 32 cm de haut) dans la toile.
      const demi = Math.tan((camera.fov * Math.PI) / 360);
      const d = Math.max(17 / demi, 18.5 / (demi * camera.aspect));
      camera.position.set(cible.x + d * Math.sin(vue.azimut) * Math.cos(vue.hauteur), cible.y + d * Math.sin(vue.hauteur), cible.z + d * Math.cos(vue.azimut) * Math.cos(vue.hauteur));
      camera.lookAt(cible);
    }
    function projeter() {
      const points = new Map<string, Point>();
      for (const p of stick.pieces) {
        p.objet.localToWorld(monde.copy(p.ancre));
        const distance = monde.distanceTo(camera.position);
        rayon.set(camera.position, direction.copy(monde).sub(camera.position).normalize());
        const touche = rayon.intersectObject(stick.racine, true)[0];
        const cache = !!touche && touche.object.userData.piece !== p.id && touche.distance < distance - 0.6;
        monde.project(camera);
        points.set(p.id, { x: ((monde.x + 1) / 2) * largeur, y: ((1 - monde.y) / 2) * hauteur, cache });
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
      stick.racine.updateMatrixWorld(true);
      rendu.render(scene, camera);
      projeter();
    }
    demander = () => { image ||= requestAnimationFrame(dessiner); };
    viser = (angle) => { but.azimut = angle ?? REPOS.azimut; but.hauteur = angle == null ? REPOS.hauteur : 0.32; demander(); };

    const tailles = new ResizeObserver(() => {
      largeur = hote!.clientWidth;
      hauteur = hote!.clientHeight;
      if (!largeur || !hauteur) return;
      rendu.setPixelRatio(Math.min(devicePixelRatio * echelleActuelle(), 3));
      rendu.setSize(largeur, hauteur, false);
      camera.aspect = largeur / hauteur;
      camera.updateProjectionMatrix();
      demander();
    });
    tailles.observe(hote);

    // Souris : survol et clic sur une pièce, glisser pour tourner, double clic pour revenir de face.
    const souris = new THREE.Vector2();
    let depart: { x: number; y: number; azimut: number; hauteur: number; bouge: boolean } | null = null;
    function sous(ev: PointerEvent): Piece | null {
      const r = toile!.getBoundingClientRect();
      souris.set(((ev.clientX - r.left) / r.width) * 2 - 1, 1 - ((ev.clientY - r.top) / r.height) * 2);
      rayon.setFromCamera(souris, camera);
      const id = rayon.intersectObject(stick.racine, true)[0]?.object.userData.piece as string | undefined;
      return stick.pieces.find((p) => p.id === id) ?? null;
    }
    const bas = (ev: PointerEvent) => {
      depart = { x: ev.clientX, y: ev.clientY, azimut: vue.azimut, hauteur: vue.hauteur, bouge: false };
      toile!.setPointerCapture(ev.pointerId);
    };
    const bouge = (ev: PointerEvent) => {
      if (depart) {
        const dx = ev.clientX - depart.x, dy = ev.clientY - depart.y;
        if (!depart.bouge && Math.hypot(dx, dy) < 5) return;
        depart.bouge = saisi = true;
        vue.azimut = but.azimut = depart.azimut - dx * 0.011;
        vue.hauteur = but.hauteur = Math.min(1.2, Math.max(0.08, depart.hauteur + dy * 0.008));
        demander();
        return;
      }
      const p = sous(ev);
      const deja = ecran.survol?.cote === cote ? ecran.survol.controle : null;
      if ((p?.id ?? null) !== deja) ecran.survol = p ? { cote, controle: p.id } : null;
    };
    const haut = (ev: PointerEvent) => {
      const etait = depart;
      depart = null;
      saisi = false;
      if (!etait || etait.bouge) return;
      const p = sous(ev);
      if (p) ecran.selection = ecran.selection?.cote === cote && ecran.selection.controle === p.id ? null : { cote, controle: p.id };
    };
    const sorti = () => { if (ecran.survol?.cote === cote) ecran.survol = null; };
    const retour = () => viser(null);
    toile.addEventListener('pointerdown', bas);
    toile.addEventListener('pointermove', bouge);
    toile.addEventListener('pointerup', haut);
    toile.addEventListener('pointerleave', sorti);
    toile.addEventListener('dblclick', retour);

    // L'état de l'écran allume les pièces.
    const arret = $effect.root(() => {
      $effect(() => {
        for (const p of stick.pieces) eclairer(p, etatDe(controle(p.id)));
        demander();
      });
      $effect(() => {
        const s = ecran.selection;
        const p = s?.cote === cote ? stick.pieces.find((x) => x.id === s.controle) : null;
        viser(p?.vue ?? null);
      });
    });

    return () => {
      arret();
      tailles.disconnect();
      cancelAnimationFrame(image);
      toile!.removeEventListener('pointerdown', bas);
      toile!.removeEventListener('pointermove', bouge);
      toile!.removeEventListener('pointerup', haut);
      toile!.removeEventListener('pointerleave', sorti);
      toile!.removeEventListener('dblclick', retour);
      stick.liberer();
      texture.dispose();
      ombre.geometry.dispose();
      (ombre.material as THREE.Material).dispose();
      scene.environment?.dispose();
      reflets.dispose();
      rendu.dispose();
    };
  });
</script>

<div class={['hote', { saisi, vise: !!ecran.survol && ecran.survol.cote === cote }]} bind:this={hote}>
  <canvas bind:this={toile} aria-label={cote === 'G' ? 'Stick gauche en 3D : glisse pour le tourner, clique une commande' : 'Stick droit en 3D : glisse pour le tourner, clique une commande'}></canvas>
</div>

<style>
  .hote { position: relative; width: 100%; height: 100%; cursor: grab; }
  .hote.vise { cursor: pointer; }
  .hote.saisi { cursor: grabbing; }
  canvas { display: block; width: 100%; height: 100%; touch-action: none; }
</style>
