"""Extrait du DataCore (JSON produit par StarBreaker) le catalogue de l'encyclopédie :
objets (armes, armures, vêtements, composants, consommables), vaisseaux et véhicules, avec leurs noms
anglais et français, et le butin (tables de butin et objets qu'elles peuvent donner).
Usage : python -I extraire_catalogue.py <dossier json> <dossier brut> <dossier de sortie> <version_jeu> [secondes]
Écrit catalogue.json et butin.json. La lecture des entités (plus de 20 000 fichiers) est gardée dans
entites.jsonl : avec une durée en dernier argument, le script s'arrête à cette durée et reprend au lancement suivant. Chaque entrée garde son fichier d'origine (champ « source »)."""
import datetime
import json
import os
import re
import sys
import time

JSON_DIR, BRUT_DIR, SORTIE, VERSION = sys.argv[1:5]
BUDGET_S = float(sys.argv[5]) if len(sys.argv) > 5 else None
DEBUT = time.monotonic()
REC = os.path.join(JSON_DIR, 'libs', 'foundry', 'records')
ENT = os.path.join(REC, 'entities')

# Type du jeu -> genre de l'encyclopédie. Les types absents ne sont gardés que si une table de butin les donne.
GENRES = {
    'WeaponPersonal': 'arme', 'WeaponAttachment': 'accessoire', 'Grenade': 'arme', 'FPS_Deployable': 'outil',
    'FPS_Consumable': 'consommable', 'Food': 'consommable', 'Drink': 'consommable', 'Gadget': 'outil',
    'Char_Armor_Helmet': 'armure', 'Char_Armor_Torso': 'armure', 'Char_Armor_Arms': 'armure', 'Char_Armor_Legs': 'armure',
    'Char_Armor_Undersuit': 'armure', 'Char_Armor_Backpack': 'armure',
    'WeaponGun': 'arme_vaisseau', 'WeaponDefensive': 'arme_vaisseau', 'Missile': 'arme_vaisseau', 'MissileLauncher': 'arme_vaisseau',
    'Turret': 'arme_vaisseau', 'Bomb': 'arme_vaisseau',
    'Shield': 'composant', 'PowerPlant': 'composant', 'Cooler': 'composant', 'QuantumDrive': 'composant', 'Radar': 'composant',
    'JumpDrive': 'composant', 'QuantumInterdictionGenerator': 'composant', 'EMP': 'composant', 'TractorBeam': 'composant',
    'SalvageHead': 'composant', 'SalvageModifier': 'composant',
    'WeaponMining': 'minage', 'MiningModifier': 'minage',
    'Paints': 'peinture',
}
# Types sans genre gardés quand une table de butin les donne (objets à ramasser).
DIVERS = ('Misc', 'UNDEFINED', 'Cargo', 'Container', 'Currency', 'RemovableChip', 'Char_Accessory_Eyes', 'Char_Accessory_Head')
ECARTES = ('test', 'template', 's42_', '_ai_', '_npc', 'fake', 'dummy', 'placeholder', '_prop.json', 'tutorial', '_nointerior',
           '_unmanned', '_display', '_derelict', '_wreck', '_boarded', '_hijacked', '_dropship', '_showdown', '_crewless',
           '_pu_', '_ea_', '_fw_', '_s42')


def lire_ini(chemin):
    d = {}
    if not os.path.exists(chemin):
        return d
    with open(chemin, encoding='utf-8-sig', errors='replace') as f:
        for ligne in f:
            if '=' in ligne:
                k, v = ligne.rstrip('\n').split('=', 1)
                d[k.split(',')[0].strip().lower()] = v.strip()
    return d


LOC_EN = lire_ini(os.path.join(BRUT_DIR, 'Data', 'Localization', 'english', 'global.ini'))
LOC_FR = lire_ini(os.path.join(BRUT_DIR, 'Data', 'Localization', 'french_(france)', 'global.ini'))


def texte(cle, table):
    if not isinstance(cle, str) or not cle.startswith('@'):
        return None
    v = table.get(cle[1:].lower())
    if not v or 'PLACEHOLDER' in v.upper() or v[0] in '@!' or v.upper().startswith('LOC_'):
        return None
    return v.replace('\\n', '\n').strip()


def ref(chemin):
    if not isinstance(chemin, str) or 'records/' not in chemin:
        return None
    return chemin.split('records/', 1)[1]


def charger(rel):
    with open(os.path.join(REC, rel), encoding='utf-8') as f:
        return json.load(f)


# --- Étiquettes (tags) : identifiant -> nom, et ancêtres de chaque étiquette ---
NOM_TAG, PARENT_TAG = {}, {}


def lire_tags(noeud, parent=None):
    ident = noeud.get('_RecordId_')
    NOM_TAG[ident] = noeud.get('tagName')
    PARENT_TAG[ident] = parent
    for enfant in noeud.get('children') or []:
        lire_tags(enfant, ident)


for racine in charger('tagdatabase/tagdatabase.tagdatabase.json')['_RecordValue_']['tags']:
    lire_tags(racine)


def avec_ancetres(ids):
    tout = set()
    for i in ids:
        while i and i not in tout:
            tout.add(i)
            i = PARENT_TAG.get(i)
    return tout


def ids_tags(liste):
    return [t.get('_RecordId_') for t in liste or [] if isinstance(t, dict) and t.get('_RecordId_')]


# --- Fabricants ---
FABRICANTS = {}


def fabricant(rel):
    if not rel:
        return None
    if rel not in FABRICANTS:
        try:
            v = charger(rel)['_RecordValue_']
            FABRICANTS[rel] = texte((v.get('Localization') or {}).get('Name'), LOC_EN)
        except OSError:
            FABRICANTS[rel] = None
    return FABRICANTS[rel]


# --- Passe sur les entités ---
def composant(valeur, type_):
    for c in valeur.get('Components') or []:
        if isinstance(c, dict) and c.get('_Type_') == type_:
            return c
    return None


def lire_entite(chemin, rel, dossier):
    """Une entité du jeu -> entrée du catalogue, ou None si elle n'a pas de nom affichable."""
    try:
        with open(chemin, encoding='utf-8') as fh:
            d = json.load(fh)
    except (OSError, ValueError):
        return None
    v = d.get('_RecordValue_') or {}
    attache = composant(v, 'SAttachableComponentParams')
    ad = (attache or {}).get('AttachDef') or {}
    loc = ad.get('Localization') or {}
    nom_en = texte(loc.get('Name'), LOC_EN)
    if not nom_en:
        return None
    vehicule = composant(v, 'VehicleComponentParams')
    e = {
        'id': d.get('_RecordId_'),
        'classe': d.get('_RecordName_', '').split('.', 1)[-1],
        'nom': nom_en,
        'nom_fr': texte(loc.get('Name'), LOC_FR),
        'type': ad.get('Type'),
        'sous_type': ad.get('SubType') if ad.get('SubType') not in (None, 'UNDEFINED') else None,
        'taille': ad.get('Size'),
        'grade': ad.get('Grade'),
        'fabricant': fabricant(ref(ad.get('Manufacturer'))),
        'desc': texte(loc.get('Description'), LOC_EN),
        'desc_fr': texte(loc.get('Description'), LOC_FR),
        'source': rel,
        '_tags': ids_tags(v.get('tags')),
    }
    if vehicule:
        e['genre'] = 'vehicule' if dossier == 'groundvehicles' else 'vaisseau'
        e['equipage'] = vehicule.get('crewSize')
        e['role'] = texte(vehicule.get('vehicleRole'), LOC_EN)
        e['role_fr'] = texte(vehicule.get('vehicleRole'), LOC_FR)
        e['metier'] = texte(vehicule.get('vehicleCareer'), LOC_EN)
        e['metier_fr'] = texte(vehicule.get('vehicleCareer'), LOC_FR)
        boite = vehicule.get('maxBoundingBoxSize') or {}
        if boite.get('y'):
            e['dimensions_m'] = [boite.get('x'), boite.get('y'), boite.get('z')]
        e['fabricant'] = fabricant(ref(vehicule.get('manufacturer'))) or e['fabricant']
    elif dossier != 'scitem':
        return None
    elif (ad.get('Type') or '').startswith('Char_Clothing'):
        e['genre'] = 'vetement'
    else:
        e['genre'] = GENRES.get(ad.get('Type'))
    return e


# Reprise : une ligne par fichier déjà lu (entrée, ou seulement son chemin s'il n'a rien donné).
os.makedirs(SORTIE, exist_ok=True)
CACHE = os.path.join(SORTIE, 'entites.jsonl')
entrees, lus = [], set()
if os.path.exists(CACHE):
    with open(CACHE, encoding='utf-8') as fh:
        for ligne in fh:
            try:
                e = json.loads(ligne)
            except ValueError:
                continue  # dernière ligne coupée par un arrêt
            lus.add(e['source'])
            if e.get('id'):
                entrees.append(e)
termine = True
with open(CACHE, 'a', encoding='utf-8') as cache:
    for dossier in ('spaceships', 'groundvehicles', 'scitem'):
        for racine, sous, fichiers in os.walk(os.path.join(ENT, dossier)):
            sous.sort()
            for f in sorted(fichiers):
                if not f.endswith('.json'):
                    continue
                chemin = os.path.join(racine, f)
                rel = os.path.relpath(chemin, ENT).replace('\\', '/')
                if rel in lus or any(x in rel.lower() for x in ECARTES):
                    continue
                if BUDGET_S and time.monotonic() - DEBUT > BUDGET_S:
                    termine = False
                    break
                e = lire_entite(chemin, rel, dossier)
                cache.write(json.dumps(e or {'source': rel}, ensure_ascii=False) + '\n')
                if e:
                    entrees.append(e)
            if not termine:
                break
        if not termine:
            break
if not termine:
    print(f"{len(entrees)} entrées lues, à poursuivre : relancer la même commande.")
    sys.exit(0)
for e in entrees:
    e['_tags'] = avec_ancetres(e['_tags'])

# Un vaisseau a plusieurs fiches (variantes internes) : on garde la plus courte par nom.
vus = {}
for e in entrees:
    if e.get('genre') in ('vaisseau', 'vehicule'):
        cle = e['nom']
        if cle not in vus or len(e['classe']) < len(vus[cle]['classe']):
            vus[cle] = e
entrees = [e for e in entrees if e.get('genre') not in ('vaisseau', 'vehicule') or vus[e['nom']] is e]

# --- Butin : archétypes (familles d'objets choisies par étiquettes) et tables ---
BASE_BUTIN = os.path.join(REC, 'lootgeneration')
archetypes = {}
for racine, _, fichiers in os.walk(os.path.join(BASE_BUTIN, 'lootarchetypes')):
    for f in sorted(fichiers):
        if not f.endswith('.json'):
            continue
        rel = os.path.relpath(os.path.join(racine, f), REC).replace('\\', '/')
        v = charger(rel)['_RecordValue_']
        exclus = set(ids_tags((v.get('excludedTags') or {}).get('tags')))
        groupes = [[((x.get('tag') or {}).get('_RecordId_'), x.get('weight') or 0) for x in g.get('entries') or []]
                   for g in v.get('secondaryOrGroups') or []]
        choix = []
        for entree in (v.get('primaryOrGroup') or {}).get('entries') or []:
            principal = (entree.get('tag') or {}).get('_RecordId_')
            plus = entree.get('additionalTags') or {}
            requis = set(ids_tags(plus.get('positiveTags'))) | ({principal} if principal else set())
            interdits = set(ids_tags(plus.get('negativeTags'))) | exclus
            if not requis:
                continue
            # Groupes secondaires (rareté…) : l'objet doit porter une étiquette de chaque groupe ; son poids s'y lit.
            objets = []
            for e in entrees:
                if not requis <= e['_tags'] or interdits & e['_tags'] or (not e.get('genre') and e.get('type') not in DIVERS):
                    continue
                poids = 1.0
                for g in groupes:
                    poids *= max((p for t, p in g if t in e['_tags']), default=0)
                if poids > 0:
                    objets.append((e['id'], poids))
            objets.sort()
            somme = sum(p for _, p in objets)
            c = {'nom': entree.get('name') or NOM_TAG.get(principal), 'poids': entree.get('weight') or 0,
                 'etiquettes': [NOM_TAG.get(t) for t in sorted(requis, key=lambda t: NOM_TAG.get(t) or '')],
                 'objets': [o for o, _ in objets]}
            if len({p for _, p in objets}) > 1:
                # Part de chaque objet dans la famille, en pour cent, quand elles ne sont pas égales.
                c['parts_pct'] = [round(100 * p / somme, 3) for _, p in objets]
            choix.append(c)
        archetypes[f[:-5]] = {'id': f[:-5], 'choix': choix, 'source': 'libs/foundry/records/' + rel}

tables = []
for racine, _, fichiers in sorted(os.walk(os.path.join(BASE_BUTIN, 'loottables'))):
    for f in sorted(fichiers):
        if not f.endswith('.json'):
            continue
        rel = os.path.relpath(os.path.join(racine, f), REC).replace('\\', '/')
        v = charger(rel)['_RecordValue_']
        lignes = []
        for a in v.get('lootArchetypes') or []:
            rel_a = ref(a.get('archetype'))
            if not rel_a:
                continue
            bornes = a.get('numberOfResultsConstraints') or {}
            lignes.append({'archetype': os.path.basename(rel_a)[:-5], 'poids': a.get('weight') or 0,
                           'min': bornes.get('minResults'), 'max': bornes.get('maxResults')})
        total = sum(x['poids'] for x in lignes)
        for x in lignes:
            x['part_pct'] = round(100 * x['poids'] / total, 2) if total else None
        contexte = os.path.relpath(racine, os.path.join(BASE_BUTIN, 'loottables')).replace('\\', '/')
        tables.append({'id': f[:-5], 'contexte': '' if contexte == '.' else contexte, 'familles': lignes,
                       'source': 'libs/foundry/records/' + rel})

donnes = {o for a in archetypes.values() for c in a['choix'] for o in c['objets']}

# --- Catalogue : objets d'un genre connu, ou donnés par une table de butin ---
descriptions, index_desc = [], {}


def rang_desc(t):
    if not t:
        return None
    if t not in index_desc:
        index_desc[t] = len(descriptions)
        descriptions.append(t)
    return index_desc[t]


objets = []
for e in sorted(entrees, key=lambda e: (e.get('genre') or 'zz', e['nom'], e['classe'])):
    if not e.get('genre'):
        if e['id'] not in donnes:
            continue
        e['genre'] = 'divers'
    o = {k: val for k, val in e.items() if not k.startswith('_') and k not in ('desc', 'desc_fr') and val is not None}
    d_en, d_fr = rang_desc(e['desc']), rang_desc(e['desc_fr'])
    if d_en is not None:
        o['desc'] = d_en
    if d_fr is not None:
        o['desc_fr'] = d_fr
    objets.append(o)

gardes = {o['id'] for o in objets}
for a in archetypes.values():
    for c in a['choix']:
        assert all(o in gardes for o in c['objets'])

maintenant = datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
entete = {'version_jeu': VERSION, 'lu_le': maintenant, 'source': 'datacore-local'}
with open(os.path.join(SORTIE, 'catalogue.json'), 'w', encoding='utf-8') as f:
    json.dump(dict(entete, confiance='haute',
                   remarque="Champ source relatif à libs/foundry/records/entities/. desc et desc_fr sont des rangs dans « descriptions ».",
                   descriptions=descriptions, objets=objets), f, ensure_ascii=False, separators=(',', ':'))
with open(os.path.join(SORTIE, 'butin.json'), 'w', encoding='utf-8') as f:
    json.dump(dict(entete, confiance='moyenne',
                   remarque=("part_pct = part d'une famille dans le tirage d'une table (lue dans le jeu). Les objets d'une famille sont "
                             "retrouvés par leurs étiquettes : la chance d'un objet précis est une estimation (tirage supposé égal, "
                             "selon le poids de sa rareté). Le lieu où une table sert n'est pas dans le DataCore."),
                   archetypes=sorted(archetypes.values(), key=lambda a: a['id']), tables=tables), f, ensure_ascii=False, separators=(',', ':'))
print(f"{len(objets)} objets, {len(descriptions)} descriptions, {len(archetypes)} archétypes, {len(tables)} tables -> {SORTIE}")
