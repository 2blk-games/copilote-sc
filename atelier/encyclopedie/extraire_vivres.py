"""Extrait du DataCore 5.0 (JSON produit par StarBreaker) ce qui se mange et se boit : valeur nutritive (faim rendue),
hydratation (soif rendue), effets et leur durée, alcool. Les chiffres sont ceux que le jeu écrit aussi dans la description
des objets (NDR, HEI, Effects).
Usage : python -I extraire_vivres.py <dossier 5.0-json> <dossier 5.0-brut> <sortie.json> <version_jeu>"""
import glob, json, os, sys, datetime

JSON_DIR, BRUT_DIR, SORTIE, VERSION = sys.argv[1:5]
REC = os.path.join(JSON_DIR, 'libs', 'foundry', 'records')

def lire_ini(chemin):
    d = {}
    if not os.path.exists(chemin):
        return d
    with open(chemin, encoding='utf-8-sig', errors='replace') as f:
        for l in f:
            if '=' in l:
                k, v = l.rstrip('\n').split('=', 1)
                d[k.split(',')[0].lower()] = v
    return d

LOC_EN = lire_ini(os.path.join(BRUT_DIR, 'Data', 'Localization', 'english', 'global.ini'))
LOC_FR = lire_ini(os.path.join(BRUT_DIR, 'Data', 'Localization', 'french_(france)', 'global.ini'))

def texte(cle):
    """Texte anglais et français d'une clé « @... » ; None si le jeu n'a pas de vrai texte."""
    if not cle:
        return None, None
    k = cle.lstrip('@').lower()
    en, fr = LOC_EN.get(k), LOC_FR.get(k)
    if en and ('PLACEHOLDER' in en or en.startswith('<=') or en.startswith('@')):
        en = None
    if fr and ('TRANSLATION NOT FOUND' in fr or 'PLACEHOLDER' in fr):
        fr = None
    def propre(s):
        if not s:
            return None
        # La description commence par « Manufacturer: … \n Item Type: … » : on garde le dernier paragraphe.
        return s.split('\\n\\n')[-1].replace('\\n', ' ').strip()
    return propre(en), propre(fr)

def charger(chemin):
    with open(chemin, encoding='utf-8') as f:
        return json.load(f)

def rel(chemin):
    return os.path.relpath(chemin, JSON_DIR).replace('\\', '/')

# --- Substances (consumabletypes.json) ---
BASE = os.path.join(REC, 'consumabletypesdatabase', 'consumabletypes.json')
substances = {}
def parcourir(o):
    if isinstance(o, dict):
        if o.get('_Type_') == 'ConsumableSubtype' and 'typeName' in o:
            substances[o['_RecordId_']] = o
        for v in o.values():
            parcourir(v)
    elif isinstance(o, list):
        for v in o:
            parcourir(v)
parcourir(charger(BASE))

# --- Vivres ---
vivres, vus = [], set()
DOSSIER = os.path.join(REC, 'entities', 'scitem', 'carryables', '1h')
for chemin in sorted(glob.glob(os.path.join(DOSSIER, '*.json'))):
    ident = os.path.basename(chemin)[:-5]
    fiche = charger(chemin)
    fiche = fiche.get('_RecordValue_', fiche)
    comp = {c.get('_Type_'): c for c in fiche.get('Components', []) if isinstance(c, dict)}
    conso, achat = comp.get('SCItemConsumableParams'), comp.get('SCItemPurchasableParams')
    if not conso or not achat:
        continue
    nom_en, nom_fr = texte(achat.get('displayName'))
    if not nom_en or nom_en in vus:
        continue  # les habillages d'un même produit portent le même nom et les mêmes chiffres
    volume = (conso.get('consumableVolume') or {}).get('microSCU') or 0
    faim = soif = bdl = 0.0
    effets, connu = {}, False
    for contenu in conso.get('defaultContents', []):
        s = substances.get((contenu.get('consumableSubtype') or {}).get('_RecordId_'))
        if not s:
            continue
        connu = True
        dose = volume * (contenu.get('ratio') or 0)
        for e in s.get('effectsPerMicroSCU', []):
            t = e.get('_Type_')
            if t == 'ConsumableEffectModifyActorStatus':
                points = (e.get('statPointChange') or 0) * dose
                if e.get('statType') == 'Hunger':
                    faim += points
                elif e.get('statType') == 'Thirst':
                    soif += points
                elif e.get('statType') == 'BloodDrugLevel':
                    bdl += points
            elif t == 'ConsumableEffectAddBuffEffect' and e.get('buffType'):
                effets[e['buffType']] = (e.get('buffDurationOverride') or {}).get('durationOverride')
    if not connu or (faim <= 0 and soif <= 0 and bdl <= 0):
        continue
    vus.add(nom_en)
    vivres.append({
        'id': ident, 'nom': nom_en, 'nom_fr': nom_fr,
        'genre': 'boisson' if soif > faim else 'nourriture',
        'faim': round(faim, 1), 'soif': round(soif, 1), 'bdl': round(bdl, 1),
        'effets': [{'type': t, **({'duree_s': d} if d else {})} for t, d in effets.items()],
        'fiche': rel(chemin),
    })

sortie = {
    'meta': {
        'version_jeu': VERSION, 'lu_le': datetime.date.today().isoformat(),
        'source': 'DataCore (consumabletypesdatabase, entities/scitem/carryables/1h), JSON StarBreaker',
        'confiance': 'moyenne',
        'limites': "Valeurs des fiches pour l'objet entier, pas mesurées en jeu. Ce que fait chaque effet n'est pas écrit dans les fiches.",
    },
    'vivres': vivres,
}
with open(SORTIE, 'w', encoding='utf-8') as f:
    json.dump(sortie, f, ensure_ascii=False, indent=1)
print(len(vivres), 'vivres')
