// Un texte coupé par « … » se lit en entier au survol. Plutôt que d'y penser champ par champ, l'app
// regarde l'élément survolé : s'il est réellement coupé (une ligne à points de suspension, ou un nombre
// de lignes limité), elle lui donne son texte complet en bulle. Un `title` écrit à la main n'est jamais
// remplacé, et la bulle est retirée dès que le texte tient de nouveau.

const MARQUE = 'texteEntier';

function coupe(el: HTMLElement): boolean {
  const style = getComputedStyle(el);
  if (style.textOverflow === 'ellipsis' && style.overflowX !== 'visible') return el.scrollWidth > el.clientWidth + 1;
  const lignes = style.getPropertyValue('-webkit-line-clamp');
  return lignes !== '' && lignes !== 'none' && el.scrollHeight > el.clientHeight + 1;
}

/** Cherche, de l'élément survolé vers ses parents proches, celui dont le texte est coupé. */
function elementCoupe(depart: HTMLElement): HTMLElement | null {
  let el: HTMLElement | null = depart;
  for (let i = 0; el && i < 4; i++, el = el.parentElement) {
    if (el.dataset[MARQUE] != null || coupe(el)) return el;
  }
  return null;
}

export function direTexteEntier(racine: Document = document) {
  racine.addEventListener('mouseover', (e) => {
    if (!(e.target instanceof HTMLElement)) return;
    const el = elementCoupe(e.target);
    if (!el) return;
    const pose = el.dataset[MARQUE] != null;
    if (el.title && !pose) return;
    if (coupe(el)) {
      el.title = el.innerText.replace(/\s+/g, ' ').trim();
      el.dataset[MARQUE] = '';
    } else if (pose) {
      el.removeAttribute('title');
      delete el.dataset[MARQUE];
    }
  }, { passive: true });
}
