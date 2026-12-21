"""Extrait du DataCore 5.0 (JSON produit par StarBreaker) les données de minage en vaisseau :
lasers, modules, gadgets, éléments minables, paramètres globaux et vaisseaux de minage.
Usage : python extraire_minage.py <dossier 5.0-json> <dossier 5.0-brut> <sortie.json> <version_jeu>
Chaque valeur garde son fichier d'origine (champ « source »)."""
import json, os, re, sys, datetime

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

def nom(cle):
    if not cle or not cle.startswith('@'):
        return None, None
    k = cle[1:].lower()
    return LOC_EN.get(k), LOC_FR.get(k)

def charger(chemin):
    with open(chemin, encoding='utf-8') as f:
        return json.load(f)

def rel(chemin):
    return os.path.relpath(chemin, JSON_DIR).replace('\\', '/')

def composants(d):
    return d.get('_RecordValue_', {}).get('Components', []) or []

def attachdef(d):
    for c in composants(d):
        if isinstance(c, dict) and 'AttachDef' in c:
            return c['AttachDef']
    return {}

def val(m, cle):
    v = (m or {}).get(cle)
    return v.get('value') if isinstance(v, dict) else None

MODS = ['laserInstability', 'resistanceModifier', 'optimalChargeWindowSizeModifier',
        'optimalChargeWindowRateModifier', 'catastrophicChargeWindowRateModifier',
        'shatterdamageModifier', 'clusterFactorModifier', 'filterModifier']

def mods_laser(m):
    return {k: val(m, k) for k in MODS if val(m, k) is not None}

def entites(dossier):
    base = os.path.join(REC, 'entities', 'scitem', dossier)
    for racine, _, fichiers in os.walk(base):
        for f in fichiers:
            if f.endswith('.json'):
                yield os.path.join(racine, f)

def interdit(nom_fichier):
    n = nom_fichier.lower()
    return any(x in n for x in ('template', 'test', '_ai_', 'npc', 'fake'))

# --- Lasers ---
lasers = []
for f in entites(os.path.join('ships', 'weapons')):
    if interdit(os.path.basename(f)):
        continue
    d = charger(f)
    ad = attachdef(d)
    if ad.get('Type') != 'WeaponMining':
        continue
    laser = {'id': d['_RecordName_'].split('.', 1)[1], 'taille': ad.get('Size'), 'source': rel(f)}
    laser['nom'], laser['nom_fr'] = nom(ad.get('Localization', {}).get('Name'))
    emplacements = 0
    for c in composants(d):
        if not isinstance(c, dict):
            continue
        for fa in c.get('fireActions', []) or []:
            if fa.get('hitType') == 'ElectricArc':
                laser['puissance'] = fa.get('damagePerSecond', {}).get('DamageEnergy')
                laser['portee_pleine_m'] = fa.get('fullDamageRange')
                laser['portee_nulle_m'] = fa.get('zeroDamageRange')
            if fa.get('hitType') == 'Extraction':
                laser['extraction'] = fa.get('damagePerSecond', {}).get('DamageEnergy')
        if 'throttleMinimum' in c:
            laser['gaz_minimum'] = c.get('throttleMinimum')
            laser['modificateurs'] = mods_laser(c.get('miningLaserModifiers'))
            fp = (c.get('filterParams') or {}).get('filterModifier')
            if isinstance(fp, dict):
                laser['modificateurs']['filterModifier'] = fp.get('value')
        for p in c.get('Ports', []) or []:
            if any(t.get('Type') == 'MiningModifier' for t in p.get('Types', []) or []):
                emplacements += 1
    laser['emplacements_modules'] = emplacements
    if laser.get('puissance'):
        lasers.append(laser)

# --- Modules et gadgets ---
def lire_modifiable(f):
    d = charger(f)
    ad = attachdef(d)
    r = {'id': d['_RecordName_'].split('.', 1)[1], 'type': ad.get('Type'), 'source': rel(f)}
    r['nom'], r['nom_fr'] = nom(ad.get('Localization', {}).get('Name'))
    for c in composants(d):
        if isinstance(c, dict) and 'modifiers' in c and 'charges' in c:
            r['charges'] = c.get('charges')
            mods = {}
            for m in c.get('modifiers') or []:
                life = (m.get('modifierLifetime') or {}).get('lifetime')
                if life:
                    r['duree_s'] = life
                ws = ((m.get('weaponModifier') or {}).get('weaponStats') or {})
                if ws.get('damageMultiplier') not in (None, 1.0):
                    mods['puissance_mult'] = ws['damageMultiplier']
                mods.update(mods_laser(m.get('MiningLaserModifier')))
            r['modificateurs'] = mods
    return r

modules, gadgets = [], []
for f in entites(os.path.join('ships', 'utility', 'mining')):
    if interdit(os.path.basename(f)) or 'mining_modules_' not in os.path.basename(f) or 'vehiclemod' in f:
        continue
    r = lire_modifiable(f)
    r['actif'] = 'active' in os.path.basename(f)
    modules.append(r)
for f in entites(os.path.join('weapons', 'devices')):
    if os.path.basename(f).startswith('mining_gadget_'):
        gadgets.append(lire_modifiable(f))

# --- Éléments minables ---
elements = []
dossier_el = os.path.join(REC, 'mining', 'mineableelements')
for f in sorted(os.listdir(dossier_el)):
    if 'template' in f or 'test' in f:
        continue
    v = charger(os.path.join(dossier_el, f))['_RecordValue_']
    elements.append({'id': f[:-5], 'resistance': v.get('elementResistance'), 'instabilite': v.get('elementInstability'),
                     'source': rel(os.path.join(dossier_el, f))})

glob = charger(os.path.join(REC, 'mining', 'miningglobalparamsship_v5.json'))['_RecordValue_']
globaux = {k: glob.get(k) for k in ('powerCapacityPerMass', 'decayPerMass', 'resistanceCurveFactor',
                                    'optimalWindowSize', 'optimalWindowFactor', 'cSCUPerVolume')}
globaux['source'] = 'libs/foundry/records/mining/miningglobalparamsship_v5.json'

# --- Vaisseaux équipés d'un laser de minage par défaut ---
ids_lasers = {l['id'].lower() for l in lasers}
vaisseaux = []
for sous in ('spaceships', 'groundvehicles'):
    base = os.path.join(REC, 'entities', sous)
    if not os.path.isdir(base):
        continue
    for racine, _, fichiers in os.walk(base):
        for f in fichiers:
            if not f.endswith('.json') or interdit(f):
                continue
            t = open(os.path.join(racine, f), encoding='utf-8').read()
            if 'mining_laser' not in t.lower():
                continue
            if any(x in f for x in ('unmanned', 'collector', 'pu_ai', '_ai_')):
                continue
            refs = re.findall(r'"entityClassReference"\s*:\s*"[^"]*/([^"/]+)\.json"', t)
            refs += re.findall(r'"entityClassName"\s*:\s*"([^"]+)"', t)
            par_defaut = [x.lower() for x in refs if x.lower() in ids_lasers]
            if par_defaut:
                cle = re.search(r'"vehicleName"\s*:\s*"(@[^"]+)"', t)
                n_en, n_fr = nom(cle.group(1)) if cle else (None, None)
                vaisseaux.append({'id': f[:-5], 'nom': n_en, 'lasers_par_defaut': par_defaut,
                                  'source': rel(os.path.join(racine, f))})

sortie = {
    'version_jeu': VERSION,
    'lu_le': datetime.date.today().isoformat(),
    'source': 'Data.p4k (Game2.dcb + global.ini) extrait par StarBreaker',
    'confiance': 'haute',
    'globaux': globaux,
    'lasers': sorted(lasers, key=lambda l: (str(l['taille']), l['id'])),
    'modules': sorted(modules, key=lambda m: m['id']),
    'gadgets': sorted(gadgets, key=lambda g: g['id']),
    'elements': elements,
    'vaisseaux': sorted(vaisseaux, key=lambda v: v['id']),
}
with open(SORTIE, 'w', encoding='utf-8') as f:
    json.dump(sortie, f, ensure_ascii=False, indent=1)
print(len(lasers), 'lasers,', len(modules), 'modules,', len(gadgets), 'gadgets,', len(elements), 'éléments,', len(vaisseaux), 'vaisseaux')
