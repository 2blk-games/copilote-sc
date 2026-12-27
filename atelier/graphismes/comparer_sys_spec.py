#!/usr/bin/env python3
"""Dit quels niveaux graphiques ont changé dans une nouvelle version du jeu.

    python3 atelier/graphismes/comparer_sys_spec.py <dossier des sys_spec_*.cfg> [graphismes.json]

Le dossier est celui où StarBreaker a extrait Config/CVarGroups/sys_spec_*.cfg de Data.p4k. Rien n'est écrit :
le script compare avec les empreintes du paquet et rend 1 s'il y a une différence.
"""
import hashlib
import json
import sys
from pathlib import Path

PAQUET = Path(__file__).resolve().parents[2] / "donnees/patchs/5.0.0/graphismes.json"


def main() -> int:
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    connues = json.loads(Path(sys.argv[2] if len(sys.argv) > 2 else PAQUET).read_text("utf-8"))["empreintes"]
    # Tous les sys_spec_*.cfg ne nous servent pas : seuls ceux du paquet et les nouveaux noms sont signalés.
    lus = {f.name: hashlib.sha256(f.read_bytes()).hexdigest() for f in Path(sys.argv[1]).rglob("sys_spec_*.cfg")}
    changes = sorted(n for n in connues if n in lus and lus[n] != connues[n])
    absents = sorted(set(connues) - set(lus))
    nouveaux = sorted(set(lus) - set(connues))
    for titre, noms in (("Changés", changes), ("Absents", absents), ("Nouveaux", nouveaux)):
        if noms:
            print(f"{titre} : {', '.join(noms)}")
    if not (changes or absents or nouveaux):
        print(f"Les {len(connues)} fichiers sont identiques.")
    return int(bool(changes or absents or nouveaux))


if __name__ == "__main__":
    sys.exit(main())
