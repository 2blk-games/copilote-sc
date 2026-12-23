#!/usr/bin/env python3
"""Mesure la qualité de traductions françaises (global.ini) face au texte anglais du même patch.

À relancer à chaque patch (docs/routine-patch.md). Bibliothèque standard seulement.

    python3 outils/traductions/mesurer.py anglais.ini scefra=scefra.ini circuspes=circuspes.ini

Ce que le script sait dire : textes manquants, phrases restées en anglais, variables du jeu
(~mission(...), %ls) perdues ou ajoutées, fabricant différent dans les fiches d'objets. Ce qu'il ne sait pas dire : si une phrase est bien tournée.
"""
import json
import re
import sys

MOT = re.compile(r"[^\W\d_]{2,}")
FR = re.compile(r"\b(le|la|les|des|du|une?|est|et|pour|dans|vous|votre|tu|avec|sur|aux?|par|ce|cette|qui|que)\b", re.I)
EN = re.compile(r"\b(the|and|of|to|is|for|with|you|your|this|that|from|are|on|in|it|a)\b", re.I)
VAR_MISSION = re.compile(r"~\w+\([^)|]*")
VAR_FORMAT = re.compile(r"%(?:\d+\$)?(?:ls|\.?\d*f|[sdiu])")
FABRICANT_EN = re.compile(r"Manufacturer\s*:\s*([^\\]+)")
FABRICANT_FR = re.compile(r"Fabricant\s*:\s*([^\\]+)")
# Deux écritures du même fabricant (les fiches anglaises de CIG en mélangent).
ALIAS = {
    "gnp": "groupe nouveau paradigme",
    "rsi": "roberts space industries",
    "aegis dynamic": "aegis dynamics",
    "lighting power ltd.": "lightning power ltd.",
    "lightning bolt co.": "lightning bolt company",
}
PHRASE = 6  # nombre de mots à partir duquel un texte compte comme une phrase


def lire(chemin):
    """Clés en minuscules et sans suffixe (« ,P » = texte provisoire de CIG) → texte."""
    textes = {}
    with open(chemin, encoding="utf-8-sig", errors="replace") as f:
        for ligne in f:
            if "=" in ligne and not ligne.startswith("#"):
                cle, valeur = ligne.rstrip("\r\n").split("=", 1)
                textes[cle.split(",")[0].strip().lower()] = valeur
    return textes


def fabricant(trouve):
    nom = trouve.group(1).strip().lower()
    return ALIAS.get(nom, nom)


def mission(texte):
    return {v.lower() for v in VAR_MISSION.findall(texte)}


def mesurer(anglais, fr):
    phrases = [c for c, t in anglais.items() if len(MOT.findall(t)) >= PHRASE]
    communes = [c for c in anglais if c in fr]

    def en_anglais(c):
        t = fr[c]
        return t.strip() == anglais[c].strip() or len(EN.findall(t)) > len(FR.findall(t))

    # Une fiche qui cite un autre fabricant existant a été copiée d'un autre objet. Les simples
    # variantes d'écriture (« Unknown » → « Inconnu ») ne comptent pas.
    fiches = [
        (fabricant(a), fabricant(f))
        for c in communes
        if (a := FABRICANT_EN.search(anglais[c])) and (f := FABRICANT_FR.search(fr[c]))
    ]
    fabricants = {a for a, _ in fiches}
    absentes = [c for c in phrases if c not in fr]
    non_traduites = [c for c in phrases if c in fr and en_anglais(c)]
    return {
        "cles": len(fr),
        "cles_absentes": len(anglais) - len(communes),
        "phrases": len(phrases),
        "phrases_absentes": len(absentes),
        "phrases_en_anglais": len(non_traduites),
        "phrases_fr_pct": round(100 * (1 - (len(absentes) + len(non_traduites)) / len(phrases)), 1),
        "fiches_objets": len(fiches),
        "fiches_fabricant_faux": sum(a != f and f in fabricants for a, f in fiches),
        "textes_accentues": sum(bool(re.search("[éèêàùçôîâû]", t)) for t in fr.values()),
        "textes_variable_perdue": sum(bool(mission(anglais[c]) - mission(fr[c])) for c in communes),
        "textes_variable_ajoutee": sum(bool(mission(fr[c]) - mission(anglais[c])) for c in communes),
        "textes_format_different": sum(
            sorted(VAR_FORMAT.findall(anglais[c])) != sorted(VAR_FORMAT.findall(fr[c])) for c in communes
        ),
    }


def main(args):
    if len(args) < 2 or any("=" not in a for a in args[1:]):
        sys.exit(__doc__)
    anglais = lire(args[0])
    print(json.dumps(
        {nom: mesurer(anglais, lire(chemin)) for nom, chemin in (a.split("=", 1) for a in args[1:])},
        ensure_ascii=False, indent=2,
    ))


if __name__ == "__main__":
    main(sys.argv[1:])
