"""Extrait du DataCore (JSON produit par StarBreaker) les grilles de soute des vaisseaux et les tailles de caisse.
Usage : python -I extraire_soutes.py <dossier 5.0-json> <dossier 5.0-brut> <sortie.json> <version_jeu>
Une grille est comptée en cases de 1,25 m (1 SCU) : largeur, longueur, hauteur. La place de chaque grille
dans le vaisseau n'est pas dans le DataCore (elle est dans le XML du véhicule) : elle n'est pas écrite ici."""
import json, os, re, sys, datetime

JSON_DIR, BRUT_DIR, SORTIE, VERSION = sys.argv[1:5]
REC = os.path.join(JSON_DIR, 'libs', 'foundry', 'records')
CASE = 1.25

def lire_ini(chemin):
    d = {}
    if os.path.exists(chemin):
        with open(chemin, encoding='utf-8-sig', errors='replace') as f:
            for l in f:
                if '=' in l:
                    k, v = l.rstrip('\n').split('=', 1)
                    d[k.split(',')[0].lower()] = v
    return d

LOC_EN = lire_ini(os.path.join(BRUT_DIR, 'Data', 'Localization', 'english', 'global.ini'))

def nom(cle):
    if not cle or not cle.startswith('@'):
        return None
    en = LOC_EN.get(cle[1:].lower())
    if not en or 'PLACEHOLDER' in en or en.startswith('<=') or en.startswith('@'):
        return None
    return en.strip()

def charger(chemin):
    with open(chemin, encoding='utf-8') as f:
        return json.load(f)

def rel(chemin):
    return os.path.relpath(chemin, JSON_DIR).replace('\\', '/')

def composant(d, type_):
    for c in ((d.get('_RecordValue_') or {}).get('Components') or []):
        if isinstance(c, dict) and c.get('_Type_') == type_:
            return c
    return None

def attachdef(d):
    return (composant(d, 'SAttachableComponentParams') or {}).get('AttachDef') or {}

def classe(d):
    return d['_RecordName_'].split('.', 1)[1]

def ref_vers_chemin(ref):
    if isinstance(ref, dict):
        ref = ref.get('_RecordPath_')
    if not isinstance(ref, str) or 'libs/foundry/records/' not in ref:
        return None
    p = ref.split('libs/foundry/records/', 1)[1]
    return os.path.join(REC, *(p if p.endswith('.json') else p + '.json').split('/'))

INDEX = {}
for racine, _, fichiers in os.walk(os.path.join(REC, 'entities', 'scitem')):
    for f in fichiers:
        if f.endswith('.json'):
            INDEX.setdefault(f[:-5].lower(), os.path.join(racine, f))

grilles = {}

def lire_grille(d, chemin):
    """Fiche d'une grille : cases [largeur, longueur, hauteur] ; None si elle n'a pas de contenant lisible."""
    cid = classe(d)
    if cid in grilles:
        return cid
    c = ref_vers_chemin((composant(d, 'SCItemInventoryContainerComponentParams') or {}).get('containerParams'))
    if not c or not os.path.exists(c):
        return None
    dim = (charger(c).get('_RecordValue_') or {}).get('interiorDimensions') or {}
    m = [dim.get(a) or 0 for a in ('x', 'y', 'z')]
    cases = [int((v + 1e-6) // CASE) for v in m]
    if not all(cases):
        return None
    grilles[cid] = {'cases': cases, 'metres': m, 'source': rel(c)}
    return cid

def parcourir(chargement, soutes):
    for e in (chargement or {}).get('entries') or []:
        chemin = ref_vers_chemin(e.get('entityClassReference')) or INDEX.get((e.get('entityClassName') or '').lower())
        if not chemin or not os.path.exists(chemin):
            continue
        d = charger(chemin)
        if attachdef(d).get('Type') == 'CargoGrid':
            cid = lire_grille(d, chemin)
            if cid:
                soutes.append([e.get('itemPortName') or '', cid])
        parcourir(e.get('loadout'), soutes)

EXCLUS = ('_pu_', '_ai_', '_ea_', '_display', '_unmanned', '_tutorial', '_s42', '_nointerior', '_test', '_derelict',
          '_wreck', '_mission', '_template', '_npc', '_gamemaster', '_indestructible', '_cinematic', '_static',
          '_teach', 'eaobjective', 'orbital_sentry', 'probe_', '_dunlevy', 'lowpoly', 'fake', 'dummy', 'placeholder')

par_nom = {}
for dossier in ('spaceships', 'groundvehicles'):
    base = os.path.join(REC, 'entities', dossier)
    for f in sorted(os.listdir(base)) if os.path.isdir(base) else []:
        if not f.endswith('.json') or any(x in f.lower() for x in EXCLUS):
            continue
        d = charger(os.path.join(base, f))
        vc = composant(d, 'VehicleComponentParams')
        n = nom(vc.get('vehicleName')) if vc else None
        if not n:
            continue
        soutes = []
        parcourir((composant(d, 'SEntityComponentDefaultLoadoutParams') or {}).get('loadout'), soutes)
        if not soutes:
            continue
        v = {'id': classe(d), 'nom': n, 'soutes': soutes}
        garde = par_nom.get(n)
        if garde is None or len(v['id']) < len(garde['id']):
            par_nom[n] = v
vaisseaux = sorted(par_nom.values(), key=lambda v: v['nom'])
utiles = {c for v in vaisseaux for _, c in v['soutes']}

# Tailles de caisse : fiches des caisses de marchandise, « carryable_tbo_fl_<n>scu_commodity_… ».
caisses = {}
tbo = os.path.join(REC, 'entities', 'scitem', 'carryables', 'tractorbeamonly')
for f in sorted(os.listdir(tbo)) if os.path.isdir(tbo) else []:
    m = re.match(r'carryable_tbo_fl_(\d+)scu_commodity_', f)
    if not m:
        continue
    dim = attachdef(charger(os.path.join(tbo, f))).get('inventoryOccupancyDimensions') or {}
    cle = (int(m.group(1)), tuple(round(dim.get(a) or 0, 3) for a in ('x', 'y', 'z')))
    caisses.setdefault(cle, [0, rel(os.path.join(tbo, f))])[0] += 1

chargement = (charger(os.path.join(REC, 'globalcargoloadingparams', os.listdir(os.path.join(REC, 'globalcargoloadingparams'))[0]))
              .get('_RecordValue_') or {})

sortie = {
    'version_jeu': VERSION,
    'lu_le': datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'),
    'source': 'datacore-local',
    'confiance': 'haute',
    'note': "Grilles de soute de l'équipement par défaut, en cases de 1,25 m : largeur, longueur, hauteur. "
            "La place des grilles dans le vaisseau et les obstacles (portes, rampes) ne sont pas dans ces fiches.",
    'caisses': [{'scu': k[0], 'metres': list(k[1]), 'fiches': v[0], 'source': v[1]} for k, v in sorted(caisses.items())],
    'chargement_auto': {'base_s': chargement.get('autoLoadingBaseLoadingTime'),
                        'par_caisse_s': {k: v for k, v in (chargement.get('autoLoadingBoxSizeLoadingTime') or {}).items() if k != '_Type_'}},
    'grilles': {c: grilles[c] for c in sorted(utiles)},
    'vaisseaux': vaisseaux,
}
with open(SORTIE, 'w', encoding='utf-8') as f:
    json.dump(sortie, f, ensure_ascii=False, separators=(',', ':'))
print(len(vaisseaux), 'vaisseaux,', len(utiles), 'grilles,', len(caisses), 'tailles de caisse')
