// L'ordinateur de bord du vaisseau parle déjà : ce qu'il dit, le Copilote peut le lui laisser (ADR 0047).
// Le jeu ne signale nulle part ce que le vaisseau vient de dire : on se fie à la liste tirée de ses
// fichiers (donnees/patchs/<version>/ordinateur-de-bord.json) et au réglage choisi par le joueur.
import type { Doublons } from './annonces';

export interface PaquetVaisseau {
  reglages: { verbosite: { defaut: number; niveaux: string[] }; volume: { defaut: number } };
  /** `niveau` : verbosité du jeu à partir de laquelle le vaisseau le dit. `copilote` : notre annonce. */
  annonces: { niveau: number; copilote: string }[];
}
/** Réglages lus dans le jeu ; null = absent du fichier, donc à sa valeur d'origine. */
export interface VoixVaisseau { verbosite: number | null; volume: number | null }

/** Le niveau de bavardage du vaisseau, 0 quand sa voix est coupée ou son volume à zéro. */
export function niveauVaisseau(p: PaquetVaisseau, v: VoixVaisseau | null): number {
  const { verbosite, volume } = p.reglages;
  return (v?.volume ?? volume.defaut) > 0 ? v?.verbosite ?? verbosite.defaut : 0;
}

/** Les annonces du Copilote que le vaisseau dit déjà, avec ses réglages du moment. */
export function doublonsVaisseau(p: PaquetVaisseau, v: VoixVaisseau | null): Doublons {
  const niveau = niveauVaisseau(p, v);
  return new Set(p.annonces.filter((a) => a.niveau <= niveau).map((a) => a.copilote));
}
