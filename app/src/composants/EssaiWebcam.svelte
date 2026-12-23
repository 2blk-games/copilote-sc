<script lang="ts">
  // L'image de la webcam, tournée comme le jeu la tournera, et un avis sur la lumière.
  // L'image reste dans cette fenêtre : ni enregistrée ni envoyée. La webcam s'éteint en quittant l'écran.
  import { onDestroy } from 'svelte';
  import { Alerte, ListeDeroulante, Pastille } from '@copilote/ui';
  import { jugerLumiere, type Lumiere } from '@copilote/suivi-visage';

  let { rotation = 0, preferee = null }: { rotation?: number; preferee?: string | null } = $props();

  let video: HTMLVideoElement | undefined = $state();
  let flux: MediaStream | null = $state.raw(null);
  let webcams: { id: string; nom: string }[] = $state([]);
  let choisie = $state('');
  let erreur = $state('');
  let ouverture = $state(false);
  let lumiere: Lumiere | null = $state(null);
  let format = $state('');
  let demande = 0;
  const toile = document.createElement('canvas');
  toile.width = 64;
  toile.height = 48;

  const ERREURS: Record<string, string> = {
    NotAllowedError: "Windows ou l'app n'a pas donné accès à la webcam. Vérifie Paramètres Windows › Confidentialité et sécurité › Caméra, puis réessaie.",
    NotFoundError: 'Aucune webcam trouvée sur ce PC.',
    NotReadableError: 'La webcam est déjà prise par un autre logiciel (le jeu, Discord, OBS…). Ferme-le, puis réessaie.',
    OverconstrainedError: 'Cette webcam ne répond plus. Rebranche-la, puis réessaie.',
  };

  async function allumer(id = choisie) {
    const n = ++demande;
    couper();
    erreur = '';
    ouverture = true;
    try {
      if (!navigator.mediaDevices) throw new DOMException('', 'NotFoundError');
      const taille = { width: { ideal: 640 }, height: { ideal: 480 } };
      let f = await navigator.mediaDevices.getUserMedia({ video: { ...taille, ...(id ? { deviceId: { exact: id } } : {}) } });
      // Les noms ne sont lisibles qu'une fois l'accès donné : on passe alors à la webcam réglée dans le jeu.
      const liste = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput').map((d, i) => ({ id: d.deviceId, nom: d.label || `Webcam ${i + 1}` }));
      let active = f.getVideoTracks()[0].getSettings().deviceId ?? '';
      const duJeu = !id && preferee ? liste.find((w) => w.nom.startsWith(preferee)) : undefined;
      if (duJeu && duJeu.id !== active) {
        f.getTracks().forEach((t) => t.stop());
        f = await navigator.mediaDevices.getUserMedia({ video: { ...taille, deviceId: { exact: duJeu.id } } });
        active = duJeu.id;
      }
      // L'écran a été quitté, ou une autre webcam demandée, pendant l'ouverture.
      if (n !== demande) { f.getTracks().forEach((t) => t.stop()); return; }
      webcams = liste;
      choisie = active;
      const r = f.getVideoTracks()[0].getSettings();
      format = r.width && r.height ? `${r.width}x${r.height}` : '';
      flux = f;
    } catch (e) {
      if (n === demande) erreur = ERREURS[(e as DOMException).name] ?? `La webcam ne s'ouvre pas : ${e}`;
    } finally {
      if (n === demande) ouverture = false;
    }
  }
  function couper() {
    flux?.getTracks().forEach((t) => t.stop());
    flux = null;
    lumiere = null;
  }
  function eteindre() { demande++; ouverture = false; couper(); }
  onDestroy(eteindre);

  $effect(() => {
    if (!video || !flux) return;
    const v = video;
    v.srcObject = flux;
    const mesurer = setInterval(() => {
      const c = toile.getContext('2d', { willReadFrequently: true });
      if (!c || v.readyState < 2) return;
      c.drawImage(v, 0, 0, toile.width, toile.height);
      lumiere = jugerLumiere(c.getImageData(0, 0, toile.width, toile.height).data);
    }, 700);
    return () => clearInterval(mesurer);
  });

  const couchee = $derived(rotation % 2 === 1);
</script>

<div class="cadre">
  {#if flux}
    <!-- svelte-ignore a11y_media_has_caption -->
    <video bind:this={video} autoplay playsinline muted style:transform="rotate({rotation * 90}deg) scale({couchee ? 0.75 : 1})"></video>
    <svg viewBox="0 0 40 30" aria-hidden="true"><ellipse cx="20" cy="14.5" rx="6" ry="8.4" /></svg>
  {:else}
    <p>{ouverture ? 'Ouverture de la webcam…' : "Regarde ce que le jeu verra de toi. L'image reste sur ton PC, rien n'est enregistré."}</p>
  {/if}
</div>
{#if erreur}<Alerte ton="danger">{erreur}</Alerte>{/if}
<div class="barre">
  {#if flux}
    <button type="button" onclick={eteindre}>Éteindre</button>
    {#if webcams.length > 1}<div class="webcams"><ListeDeroulante nom="Webcam" bind:value={choisie} choix={webcams} onchange={(id: string) => allumer(id)} /></div>{/if}
    <span class="avis">
      {#if lumiere}<Pastille ton={lumiere === 'bonne' ? 'ok' : 'attention'}>{{ bonne: 'Lumière correcte', sombre: 'Trop sombre', claire: 'Trop de lumière' }[lumiere]}</Pastille>{/if}
      {#if format}<Pastille ton="neutre">Essai en {format}</Pastille>{/if}
    </span>
  {:else}
    <button type="button" class="principal" disabled={ouverture} onclick={() => allumer()}>Allumer la webcam</button>
  {/if}
</div>
{#if flux}
  <p class="doux">{rotation ? 'L’image est tournée comme dans le réglage « Rotation de l’image ». Ta tête doit être droite.' : 'Place ta tête dans l’ovale, le visage éclairé de face, sourcils et bouche visibles.'}</p>
{/if}

<style>
  .cadre { position: relative; aspect-ratio: 4 / 3; max-width: 480px; overflow: hidden; border-radius: var(--r-grand); background: var(--c-creux); box-shadow: inset 0 0 0 1px var(--c-trait); display: grid; place-items: center; }
  video { width: 100%; height: 100%; object-fit: contain; }
  svg { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
  ellipse { fill: none; stroke: var(--c-accent); stroke-width: 0.2; stroke-dasharray: 0.9 0.7; opacity: 0.8; }
  .cadre p { max-width: 30ch; text-align: center; color: var(--c-texte-doux); margin: 0; }
  .barre { display: flex; flex-wrap: wrap; align-items: center; gap: var(--e-3); margin: var(--e-3) 0; }
  .webcams { min-width: 220px; }
  .avis { display: flex; flex-wrap: wrap; gap: var(--e-2); }
  .doux { color: var(--c-texte-doux); margin: 0; max-width: 480px; }
</style>
