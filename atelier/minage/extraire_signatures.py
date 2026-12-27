"""Extrait du DataCore (JSON produit par StarBreaker) la signature radar de chaque gisement :
le nombre que le vaisseau affiche avant qu'on voie la roche, et la taille des groupes de roches.
Usage : python -I extraire_signatures.py <dossier json> <gisements.json> <sortie.json> <version_jeu>
gisements.json est le paquet produit par extraire_gisements.py : il dit quels gisements le jeu place vraiment.
Chaque valeur garde son fichier d'origine (champ « source »)."""
import datetime
import json
import os
import sys

JSON_DIR, GISEMENTS, SORTIE, VERSION = sys.argv[1:5]
REC = os.path.join(JSON_DIR, 'libs', 'foundry', 'records')
PREFIXE = 'libs/foundry/records/'
# Rang de la signature « RS » dans le tableau de signatures du radar (les autres rangs : chaleur,
# électromagnétique, section…). Toutes les roches n'ont une valeur qu'à ce rang.
RANG_RS = 4

_cache = {}


def ref(chemin):
    return chemin.split('records/', 1)[1] if isinstance(chemin, str) and 'records/' in chemin else None


def charger(rel):
    if rel not in _cache:
        with open(os.path.join(REC, rel), encoding='utf-8') as f:
            _cache[rel] = json.load(f)['_RecordValue_']
    return _cache[rel]


def chercher(o, cle):
    """Première valeur de cette clé dans un arbre JSON."""
    if isinstance(o, dict):
        if cle in o:
            return o[cle]
        o = list(o.values())
    if isinstance(o, list):
        for v in o:
            r = chercher(v, cle)
            if r is not None:
                return r
    return None


def signature(rel_entite):
    """La signature RS d'une entité, ou None si le radar ne la voit pas."""
    s = chercher(charger(rel_entite), 'signatures')
    if not s or len(s) <= RANG_RS or not s[RANG_RS]:
        return None
    if any(v for i, v in enumerate(s) if i != RANG_RS):
        print('autre rang de signature non nul :', rel_entite, s)
    return s[RANG_RS]


def groupe(rel):
    """Taille des groupes de roches : bornes, et part de chaque tirage du jeu."""
    if not rel:
        return {'chance_pct': 0.0, 'tirages': []}
    c = charger(rel)
    params = c.get('clusterParamsArray') or []
    total = sum(p['relativeProbability'] for p in params) or 1
    return {
        'chance_pct': c['probabilityOfClustering'],
        'tirages': [{'min': p['minSize'], 'max': p['maxSize'], 'part_pct': round(100 * p['relativeProbability'] / total, 1)} for p in params],
        'source': PREFIXE + rel,
    }


with open(GISEMENTS, encoding='utf-8') as f:
    connus = {g['id']: g for g in json.load(f)['gisements'] if g['mode'] != 'cueillette'}

fiches, autres, grappes = {}, {}, {}
base = os.path.join(REC, 'harvestable', 'providerpresets', 'system')
for racine, _, fichiers in sorted(os.walk(base)):
    for f in sorted(fichiers):
        if not f.endswith('.json'):
            continue
        rel = os.path.relpath(os.path.join(racine, f), REC).replace('\\', '/')
        for g in charger(rel).get('harvestableGroups') or []:
            for e in g.get('harvestables') or []:
                preset = ref(e.get('harvestable'))
                entite = ref(charger(preset).get('entityClass')) if preset else ref(e.get('harvestableEntityClass'))
                if not entite or not e.get('relativeProbability') or not os.path.exists(os.path.join(REC, entite)):
                    continue
                rs = signature(entite)
                if rs is None:
                    continue
                ident = os.path.basename(preset or entite)[:-5]
                grappe = ref(e.get('clustering'))
                if ident in connus:
                    fiches[ident] = {'gisement': ident, 'materiau': connus[ident]['materiau'], 'mode': connus[ident]['mode'],
                                     'signature': rs, 'source': PREFIXE + entite}
                    grappes.setdefault(ident, {})[grappe] = grappes.get(ident, {}).get(grappe, 0) + 1
                else:
                    a = autres.setdefault((g.get('groupName'), rs), {'groupe': g.get('groupName'), 'signature': rs, 'exemples': [], 'grappes': []})
                    if ident not in a['exemples']:
                        a['exemples'].append(ident)
                    if grappe and grappe not in a['grappes']:
                        a['grappes'].append(grappe)

for ident, fiche in fiches.items():
    fiche['groupes'] = [groupe(r) for r in grappes[ident]]
    tailles = [t['max'] for g in fiche['groupes'] for t in g['tirages']]
    fiche['roches_max'] = max(tailles, default=1)
manquants = sorted(set(connus) - set(fiches))
if manquants:
    print('sans signature :', manquants)

paquet = {
    'version_jeu': VERSION,
    'lu_le': datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'),
    'source': 'datacore-local',
    'confiance': 'haute',
    'remarque': ("signature = valeur d'une seule roche. Le radar additionne les roches d'un même groupe : "
                 "deux roches de quantainium donnent deux fois la valeur. groupes = tirages du jeu pour la taille d'un groupe."),
    'signatures': sorted(fiches.values(), key=lambda x: (x['mode'], x['signature'], x['gisement'])),
    'autres': [{**a, 'exemples': a['exemples'][:4], 'grappes': [groupe(r) for r in a['grappes']]} for a in sorted(autres.values(), key=lambda a: a['signature'])],
}
with open(SORTIE, 'w', encoding='utf-8') as f:
    json.dump(paquet, f, ensure_ascii=False, indent=1)
print(f"{len(fiches)} signatures, {len(autres)} autres échos -> {SORTIE}")
