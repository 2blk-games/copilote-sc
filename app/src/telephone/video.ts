// Une vidéo muette derrière le panneau : le téléphone reste allumé comme devant un film.
// Le verrou d'écran (Screen Wake Lock) suffit d'habitude ; certains navigateurs l'ignorent ou le
// rendent en économie de batterie. La vidéo joue donc toujours en même temps que lui.
// Chrome garde l'écran allumé pour toute vidéo issue d'un flux qui joue sur une page visible
// (video_wake_lock.cc, lu le 23/12/2026) ; les versions plus anciennes la veulent grande et à l'écran :
// elle couvre donc la page, sous le panneau. Une image de 16 points par seconde : rien à décoder.

export interface VideoVeille {
  /** Lance ou relance la lecture. Sans effet si elle joue déjà. */
  jouer(): void;
  arreter(): void;
  /** La vidéo avance vraiment (et pas seulement « demandée »). */
  avance(): boolean;
}

export function videoVeille(surChangement: () => void): VideoVeille | null {
  const toile = document.createElement('canvas');
  if (!toile.captureStream) return null;
  toile.width = toile.height = 16;
  const g = toile.getContext('2d')!;
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.disablePictureInPicture = true;
  video.setAttribute('aria-hidden', 'true');
  video.className = 't-veille';
  document.body.prepend(video);

  let n = 0;
  let vu = -1;
  let vuLe = 0;
  let battement: ReturnType<typeof setInterval> | undefined;
  const dessiner = () => { g.fillStyle = n++ % 2 ? '#070c17' : '#080d18'; g.fillRect(0, 0, 16, 16); };
  video.addEventListener('playing', surChangement);
  video.addEventListener('pause', surChangement);

  return {
    jouer() {
      if (!battement) { dessiner(); battement = setInterval(dessiner, 1000); }
      // Android peut couper le flux d'une page restée longtemps en arrière-plan.
      const flux = video.srcObject as MediaStream | null;
      if (!flux?.active) video.srcObject = toile.captureStream();
      if (video.paused) video.play().then(surChangement, () => { /* refusée sans toucher : on réessaie au prochain appui */ });
    },
    arreter() {
      clearInterval(battement);
      battement = undefined;
      video.pause();
    },
    avance() {
      if (video.paused) return false;
      if (video.currentTime !== vu) { vu = video.currentTime; vuLe = Date.now(); }
      return Date.now() - vuLe < 5_000;
    },
  };
}
