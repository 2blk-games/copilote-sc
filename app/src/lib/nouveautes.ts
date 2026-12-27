// Les nouveautés écrites dans l'app à la compilation (dossier nouveautes/, ADR 0035).
// Une fiche reste « à essayer » tant que Nate ne l'a pas confirmée ; le statut se déduit, comme dans outils/versions/nouveautes.mjs.

export interface Nouveaute {
  id: string;
  titre: string;
  resume: string;
  etapes: string[];
  pr: number | null;
  idee: string | null;
  entre_le: string;
  version_test: string | null;
  publie_dans: string | null;
  confirme_le: string | null;
  corriger: string | null;
}

/** Le tableau de bord privé de Nate : c'est là qu'une nouveauté se confirme ou se renvoie. */
export const TABLEAU = 'https://claude.ai/artifact/QetjCvYZYQNqEvQaMiB4AP#essayer';

export const NOUVEAUTES: Nouveaute[] = Object.values(import.meta.glob<Nouveaute>('../../../nouveautes/*.json', { eager: true, import: 'default' }));

/** Ce qui est neuf dans la version installée, ce qui attend encore un essai, ce qui est confirmé et pas encore public. */
export function ranger(fiches: Nouveaute[], version: string) {
  const reste = fiches.filter((f) => !f.confirme_le || f.corriger);
  const neuves = reste.filter((f) => !f.publie_dans && f.version_test === version);
  return {
    neuves,
    attente: reste.filter((f) => !neuves.includes(f)),
    confirmees: fiches.filter((f) => f.confirme_le && !f.corriger && !f.publie_dans),
  };
}

/** Pour qui n'essaie rien : ce que la version publique installée a apporté. */
export const apportsDe = (fiches: Nouveaute[], version: string) => fiches.filter((f) => f.publie_dans === version);
