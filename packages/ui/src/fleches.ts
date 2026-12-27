// Attache Svelte pour une liste de choix (routes, plans, fiches, familles) : au clavier, les flèches haut et
// bas passent au choix voisin, Début et Fin vont aux bouts. Le choix suit le curseur, comme dans un
// explorateur de fichiers, et la ligne choisie reste en vue. À poser sur la liste : `<ul {@attach fleches}>`.
// Les choix sont les boutons posés directement dans la liste, ou dans ses `<li>`.

export function fleches(liste: HTMLElement) {
  function touche(e: KeyboardEvent) {
    const pas = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
    if (!pas && e.key !== 'Home' && e.key !== 'End') return;
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    const choix = [...liste.querySelectorAll<HTMLButtonElement>(':scope > li > button, :scope > button')].filter((b) => !b.disabled);
    const ici = choix.indexOf(document.activeElement as HTMLButtonElement);
    if (ici < 0) return;
    const vers = e.key === 'Home' ? 0 : e.key === 'End' ? choix.length - 1 : ici + pas;
    if (vers < 0 || vers >= choix.length || vers === ici) return;
    e.preventDefault();
    choix[vers].focus({ preventScroll: true });
    choix[vers].click();
    choix[vers].scrollIntoView({ block: 'nearest' });
  }
  liste.addEventListener('keydown', touche);
  return () => liste.removeEventListener('keydown', touche);
}
