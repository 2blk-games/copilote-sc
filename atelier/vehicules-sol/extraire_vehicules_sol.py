#!/usr/bin/env python3
"""Véhicules au sol : leurs sièges, leur nom et leur rôle, pour reconnaître celui où le joueur est assis.

Au volant de ces véhicules, la télémétrie du jeu n'envoie pas le bloc « vehicle » : il ne reste que le nom
du siège occupé (`ActorState.seat_name`, par exemple `GRIN_ROC_Seat_Driver_200000303037`). Ce paquet relie
chaque siège aux véhicules qui le portent.

    python3 -I extraire_vehicules_sol.py <5.0-json> <dossier Localization> <version> <jour> > vehicules_sol.json
"""
import json
import os
import re
import sys

ENTITES = "libs/foundry/records/entities"
# Copies de travail du jeu : personnages non joueurs, véhicules de mission ou d'essai.
ECARTES = re.compile(r"_ai_|_ea_|unmanned|template|indestructible|nocrimes|_prison")
# Les fiches de ces armures motorisées ne sont pas avec les véhicules : le siège dit lequel c'est.
ATLS = {
    "argo_atls_powersuit_scitem_seat_driver": ("ARGO_ATLS", "ARGO_ATLS", False),
    "argo_atls_geo_scitem_seat_driver": ("ARGO_ATLS_GEO", "ARGO_ATLS_GEO", True),
    "argo_atls_ikti_scitem_seat_driver": ("ARGO_ATLS_IKTI", "ARGO_ATLS_IKTI", False),
}


def lire_textes(fichier):
    textes = {}
    with open(fichier, encoding="utf-8-sig", errors="replace") as f:
        for ligne in f:
            cle, sep, valeur = ligne.partition("=")
            if sep:
                # Les traductions portent parfois des caractères invisibles.
                valeur = re.sub(r"[\u0590-\u05ff\u200b-\u200f]", "", valeur).replace("\u00a0", " ").replace("\\n", " ").strip()
                textes[cle.split(",")[0].strip().lower()] = valeur
    return textes


def sieges(entrees):
    for e in entrees or []:
        classe = e.get("entityClassName") or ""
        ref = e.get("entityClassReference")
        if not classe and isinstance(ref, str):
            classe = os.path.basename(ref).removesuffix(".json")
        port = (e.get("itemPortName") or "").lower()
        bas = classe.lower()
        if "seat" in port + bas and "seat" in bas and "access" not in port + bas:
            conduite = any(m in bas for m in ("driver", "pilot")) and not any(m in bas for m in ("copilot", "codriver"))
            yield classe, conduite
        suite = e.get("loadout")
        if isinstance(suite, dict):
            yield from sieges(suite.get("entries"))


def main():
    racine, textes, version, jour = sys.argv[1:5]
    en = lire_textes(os.path.join(textes, "english", "global.ini"))
    fr = lire_textes(os.path.join(textes, "french_(france)", "global.ini"))
    vehicules = []

    def noter(classe, cle, role, minage, places, liste, fiche):
        cle, role = cle.lstrip("@").lower(), (role or "").lstrip("@").lower()
        if cle not in en:
            print(f"sans nom : {classe}", file=sys.stderr)
            return
        vehicules.append({
            "classe": classe, "nom": en[cle], "nom_court": en.get(cle + "_short") or en[cle],
            "role": en.get(role), "role_fr": fr.get(role), "minage": minage, "places": places,
            "sieges": liste, "fiche": fiche,
        })

    dossier = os.path.join(racine, ENTITES, "groundvehicles")
    for nom in sorted(os.listdir(dossier)):
        if ECARTES.search(nom):
            continue
        with open(os.path.join(dossier, nom), encoding="utf-8") as f:
            d = json.load(f)
        composants = [c for c in d["_RecordValue_"]["Components"] if c]
        v = next((c for c in composants if "vehicleName" in c), None)
        if not v:
            continue
        vus = {}
        for c in composants:
            if isinstance(c.get("loadout"), dict):
                for classe, conduite in sieges(c["loadout"].get("entries")):
                    vus[classe.lower()] = vus.get(classe.lower(), False) or conduite
        role = v.get("vehicleRole") or ""
        noter(d["_RecordName_"].split(".", 1)[1], v["vehicleName"], role, "mining" in role.lower(), v.get("crewSize"),
              [{"classe": c, "conduite": p} for c, p in sorted(vus.items())], f"{ENTITES}/groundvehicles/{nom}")
    for siege, (classe, cle, minage) in ATLS.items():
        fiche = f"{ENTITES}/scitem/vehicles/seat/{siege}.json"
        if os.path.exists(os.path.join(racine, fiche)):
            noter(classe, "vehicle_name" + cle, None, minage, 1, [{"classe": siege, "conduite": True}], fiche)
    json.dump({
        "meta": {
            "version_jeu": version, "lu_le": jour, "confiance": "moyenne",
            "source": "DataCore du jeu (Data.p4k) et textes du jeu, extraits par StarBreaker ; "
                      "script atelier/vehicules-sol/extraire_vehicules_sol.py",
            "notes": [
                "Un même siège peut servir à plusieurs véhicules : l'app ne donne alors pas de nom exact.",
                "Le nom du siège envoyé au volant de ces véhicules n'a pas encore été relevé en jeu.",
            ],
        },
        "vehicules": vehicules,
    }, sys.stdout, ensure_ascii=False, indent=1)
    print()


main()
