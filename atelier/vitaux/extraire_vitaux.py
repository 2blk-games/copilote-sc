#!/usr/bin/env python3
"""Vitesse à laquelle la faim et la soif descendent (fiche du personnage), et temps que met la réserve d'air
de la combinaison à se remplir (toutes les combinaisons du jeu ont la même).

    python3 -I extraire_vitaux.py <5.0-json> <version> <jour> > vitaux.json
"""
import json
import os
import sys

FICHE = "libs/foundry/records/actorstatuscomponent/playerstatuspu.json"
COMBINAISON = ("libs/foundry/records/entities/scitem/characters/human/armor/pu_armor/undersuit/"
               "rsi_odyssey_undersuit_01_01_01.json")
JAUGES = {"Hunger": "faim", "Thirst": "soif"}

racine, version, jour = sys.argv[1:4]
with open(os.path.join(racine, FICHE), encoding="utf-8") as f:
    stats = json.load(f)["_RecordValue_"]["actorStats"]
with open(os.path.join(racine, COMBINAISON), encoding="utf-8") as f:
    composants = json.load(f)["_RecordValue_"]["Components"]
reserve = next(c for c in composants if c and c.get("_Type_") == "SCItemGasTankParams")
json.dump({
    "meta": {
        "version_jeu": version, "lu_le": jour, "confiance": "moyenne",
        "source": f"DataCore du jeu (Data.p4k), extrait par StarBreaker : {FICHE} et {COMBINAISON} ; script atelier/vitaux/extraire_vitaux.py",
        "notes": [
            "part_par_s : baisse au repos, en part de la jauge pleine. Courir, sauter, le froid et la chaleur vont plus vite.",
            "recharge_s : temps pour remplir la réserve vide dans un air respirable.",
            "La durée de cette réserve n'est pas écrite dans les fichiers : l'app la mesure en jeu.",
        ],
    },
    "jauges": {
        nom: {"part_par_s": round(s["decayRate"] / s["initialValue"], 10)}
        for s in stats
        for nom in [JAUGES.get(s.get("statType"))]
        if nom
    },
    "combinaison": {
        "recharge_s": round(sum(g["Mass"] for g in reserve["tankComposition"]) / reserve["selfRefillRate"], 1),
    },
}, sys.stdout, ensure_ascii=False, indent=1)
print()
