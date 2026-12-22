"""Extrait du DataCore (JSON produit par StarBreaker) la répartition des gisements :
quel minerai, quelle gemme ou quelle plante apparaît sur chaque planète, lune et champ d'astéroïdes,
avec sa part, et la composition des rochers.
Usage : python -I extraire_gisements.py <dossier json> <dossier brut> <sortie.json> <version_jeu>
Chaque valeur garde son fichier d'origine (champ « source »)."""
import datetime
import json
import os
import re
import sys

JSON_DIR, BRUT_DIR, SORTIE, VERSION = sys.argv[1:5]
REC = os.path.join(JSON_DIR, 'libs', 'foundry', 'records')

# Groupes du jeu -> mode de récolte du Copilote.
MODES = {
    'SpaceShip_Mineables': 'vaisseau',
    'GroundVehicle_Mineables': 'roc',
    'FPS_Mineables': 'main',
    'Harvestables': 'cueillette',
    'Havestables': 'cueillette',  # faute de frappe présente dans les fichiers du jeu
}
RARETES = ('common', 'uncommon', 'rare', 'epic', 'legendary')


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


def nom(cle):
    """Nom anglais et français d'une clé de texte (@cle), ou (None, None)."""
    if not cle or not cle.startswith('@'):
        return None, None
    k = cle[1:].lower()
    return LOC_EN.get(k), LOC_FR.get(k)


def ref(chemin):
    """Chemin relatif à records/ d'une référence « file://…/records/x.json », ou None."""
    if not isinstance(chemin, str) or 'records/' not in chemin:
        return None
    return chemin.split('records/', 1)[1]


_cache = {}


def charger(rel):
    if rel not in _cache:
        with open(os.path.join(REC, rel), encoding='utf-8') as f:
            _cache[rel] = json.load(f)
    return _cache[rel]


def source(rel):
    return 'libs/foundry/records/' + rel


def chercher(o, test):
    """Première valeur d'un arbre JSON qui satisfait test(cle, valeur)."""
    if isinstance(o, dict):
        for k, v in o.items():
            if test(k, v):
                return v
        for v in o.values():
            r = chercher(v, test)
            if r is not None:
                return r
    elif isinstance(o, list):
        for v in o:
            r = chercher(v, test)
            if r is not None:
                return r
    return None


# --- Types de ressource : identifiant -> clé de nom ---
RESSOURCES = {}


def indexer_ressources(o):
    if isinstance(o, dict):
        if o.get('_Type_') == 'ResourceType' and o.get('_RecordId_'):
            RESSOURCES[o['_RecordId_']] = o.get('displayName')
        for v in o.values():
            indexer_ressources(v)
    elif isinstance(o, list):
        for v in o:
            indexer_ressources(v)


indexer_ressources(charger('resourcetypedatabase/resourcetypedatabase.json'))


def element(rel):
    """Un élément minable (minerai brut) : identifiant, noms, source."""
    d = charger(rel)['_RecordValue_']
    rid = (d.get('resourceType') or {}).get('_RecordId_')
    en, fr = nom(RESSOURCES.get(rid))
    return {'id': os.path.basename(rel)[:-5], 'nom': en, 'nom_fr': fr}


def rarete(ident):
    for r in RARETES:
        if r in ident:
            return r
    return None


GISEMENTS = {}


def gisement(rel_preset, mode):
    """Un préréglage récoltable : rocher (avec composition) ou plante."""
    ident = os.path.basename(rel_preset)[:-5]
    if ident in GISEMENTS:
        return GISEMENTS[ident]
    g = {'id': ident, 'mode': mode, 'source': source(rel_preset)}
    preset = charger(rel_preset)['_RecordValue_']
    rel_entite = ref(preset.get('entityClass'))
    cle_nom = None
    if rel_entite and os.path.exists(os.path.join(REC, rel_entite)):
        entite = charger(rel_entite)
        rel_compo = ref(chercher(entite, lambda k, v: k == 'composition' and isinstance(v, str)))
        if rel_compo:
            compo = charger(rel_compo)['_RecordValue_']
            cle_nom = compo.get('depositName')
            parts = {}
            for p in compo.get('compositionArray') or []:
                rel_el = ref(p.get('mineableElement'))
                if not rel_el:
                    continue
                e = element(rel_el)
                # Un même élément peut figurer deux fois (deux qualités) : on additionne les parts.
                cumul = parts.setdefault(e['id'], dict(e, min_pct=0.0, max_pct=0.0))
                cumul['min_pct'] = round(cumul['min_pct'] + (p.get('minPercentage') or 0), 2)
                cumul['max_pct'] = round(cumul['max_pct'] + (p.get('maxPercentage') or 0), 2)
            g['composition'] = sorted(parts.values(), key=lambda x: -x['max_pct'])
            g['source_composition'] = source(rel_compo)
        if not cle_nom or cle_nom.upper() in ('@LOC_EMPTY', '@LOC_UNINITIALIZED'):
            cle_nom = chercher(entite, lambda k, v: k == 'Name' and isinstance(v, str)
                               and v.startswith('@') and 'LOC_' not in v.upper())
    g['nom'], g['nom_fr'] = nom(cle_nom)
    if mode != 'cueillette':
        g['rarete'] = rarete(ident)
    if not g['nom'] and g.get('composition'):
        g['nom'], g['nom_fr'] = g['composition'][0]['nom'], g['composition'][0]['nom_fr']
    # Identifiant de matériau : le dernier mot du préréglage (mining_epic_ouratite -> ouratite).
    # Il réunit le même minerai en surface et en astéroïde.
    g['materiau'] = ident if mode == 'cueillette' else re.sub(r'only$', '', ident.rsplit('_', 1)[-1].replace('asteroid', ''))
    GISEMENTS[ident] = g
    return g


def fiche_astre(ident):
    """hpp_stanton2b -> Stanton2b (nom de fiche utilisé par carte.json), sinon None."""
    m = re.fullmatch(r'hpp_(stanton|pyro|nyx)(\d)([a-f]?)', ident)
    return (m.group(1).capitalize() + m.group(2) + m.group(3)) if m else None


zones = []
base = os.path.join(REC, 'harvestable', 'providerpresets', 'system')
for racine, _, fichiers in sorted(os.walk(base)):
    for f in sorted(fichiers):
        if not f.endswith('.json'):
            continue
        rel = os.path.relpath(os.path.join(racine, f), REC).replace('\\', '/')
        ident = f[:-5]
        valeur = charger(rel)['_RecordValue_']
        morceaux = rel.split('/')
        zone = {
            'id': ident,
            'systeme': morceaux[3],
            'genre': 'champ' if 'asteroidfield' in morceaux else ('astre' if fiche_astre(ident) else 'autre'),
            'fiche': fiche_astre(ident),
            'modes': {},
            'source': source(rel),
        }
        for groupe in valeur.get('harvestableGroups') or []:
            mode = MODES.get(groupe.get('groupName'))
            if not mode:
                continue  # épaves et débris : hors de ce paquet
            elements = groupe.get('harvestables') or []
            total = sum(e.get('relativeProbability') or 0 for e in elements)
            if not total:
                continue
            parts = []
            for e in elements:
                rel_preset = ref(e.get('harvestable'))
                if not rel_preset:
                    continue
                g = gisement(rel_preset, mode)
                parts.append({'gisement': g['id'], 'materiau': g['materiau'],
                              'part_pct': round(100 * (e.get('relativeProbability') or 0) / total, 2)})
            if parts:
                zone['modes'][mode] = {
                    # Poids du groupe dans le tirage du jeu : sert à comparer deux zones, pas une densité au km².
                    'poids_groupe': groupe.get('groupProbability'),
                    'parts': sorted(parts, key=lambda p: -p['part_pct']),
                }
        if zone['modes']:
            zones.append(zone)

paquet = {
    'version_jeu': VERSION,
    'lu_le': datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'),
    'source': 'datacore-local',
    'confiance': 'haute',
    'remarque': ("part_pct = part d'un gisement parmi ceux du même mode quand le jeu en fait apparaître un dans la zone. "
                 "Ce n'est ni une densité ni une position : le jeu place les rochers au fil de l'exploration."),
    'gisements': sorted(GISEMENTS.values(), key=lambda g: g['id']),
    'zones': zones,
}
with open(SORTIE, 'w', encoding='utf-8') as f:
    json.dump(paquet, f, ensure_ascii=False, indent=1)
print(f"{len(zones)} zones, {len(GISEMENTS)} gisements -> {SORTIE}")
