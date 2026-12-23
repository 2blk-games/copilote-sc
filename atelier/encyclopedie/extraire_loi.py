"""Extrait du DataCore 5.0 (JSON produit par StarBreaker) ce que la loi du jeu écrit noir sur blanc :
juridictions, marchandises interdites, substances contrôlées, mise en fourrière, et la liste des infractions
(délit ou crime, mérites de prison).
Usage : python -I extraire_loi.py <dossier 5.0-json> <dossier 5.0-brut> <sortie.json> <version_jeu>
Les montants des amendes ne sont pas extraits : la fiche donne un prix de base et un multiplicateur dont l'emploi n'est pas sûr."""
import json, os, sys, datetime

JSON_DIR, BRUT_DIR, SORTIE, VERSION = sys.argv[1:5]
REC = os.path.join(JSON_DIR, 'libs', 'foundry', 'records')
LOI = os.path.join(REC, 'lawsystem')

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
    propre = lambda s: s.replace('\\n', ' ').strip() if s else None
    return propre(en), propre(fr)

def charger(chemin):
    with open(chemin, encoding='utf-8') as f:
        return json.load(f)

def rel(chemin):
    return os.path.relpath(chemin, JSON_DIR).replace('\\', '/')

def ref_vers_chemin(ref):
    if isinstance(ref, dict):
        ref = ref.get('_RecordPath_')
    if not isinstance(ref, str) or 'libs/foundry/records/' not in ref:
        return None
    p = ref.split('libs/foundry/records/', 1)[1]
    if not p.endswith('.json'):
        p += '.json'
    return os.path.join(REC, *p.split('/'))

def identifiant(chemin):
    return os.path.basename(chemin)[:-5]

def marchandise(ref):
    """Nom d'une marchandise d'après sa fiche : le texte du jeu « items_commodities_<nom> »."""
    chemin = ref_vers_chemin(ref)
    if not chemin:
        return None
    cle = identifiant(chemin)
    en, fr = texte('items_commodities_' + cle)
    if not en:
        return None
    return {'id': cle, 'nom': en, 'nom_fr': fr}

def valeur(x):
    """Les fiches écrivent -1 pour « non précisé »."""
    return None if x in (None, -1, -1.0) else x

# --- Infractions ---
infractions = {}
for dossier, genre in (('felonies', 'crime'), ('misdemeanours', 'delit'), ('special', 'special')):
    base = os.path.join(LOI, 'infractiondefinitions', dossier)
    for f in sorted(os.listdir(base)) if os.path.isdir(base) else []:
        if not f.endswith('.json'):
            continue
        chemin = os.path.join(base, f)
        v = charger(chemin)['_RecordValue_']
        en, fr = texte(v.get('name'))
        if not en:
            continue
        d_en, d_fr = texte(v.get('description'))
        p = v.get('defaultParameters') or {}
        r = {'id': f[:-5], 'nom': en, 'nom_fr': fr, 'description': d_en, 'description_fr': d_fr,
             'crime': valeur(p.get('isFelony')) == 1, 'source': rel(chemin)}
        if valeur(p.get('felonyMerits')):
            r['merites'] = p['felonyMerits']
        if valeur(p.get('ignoreIfAgainstPartyMember')) == 1:
            r['ignore_dans_le_groupe'] = True
        infractions[r['id']] = r

# --- Juridictions ---
juridictions = {}
base = os.path.join(LOI, 'jurisdictions')
for dossier, _, fichiers in os.walk(base):
    for f in sorted(fichiers):
        if not f.endswith('.json'):
            continue
        chemin = os.path.join(dossier, f)
        v = charger(chemin)['_RecordValue_']
        en, fr = texte(v.get('name'))
        if not en:
            continue
        parent = ref_vers_chemin(v.get('parentJurisdiction'))
        r = {'id': f[:-5], 'nom': en, 'nom_fr': fr, 'systeme': os.path.basename(dossier) if dossier != base else None,
             'parent': identifiant(parent) if parent else None, 'suit_le_parent': bool(v.get('respectsParentJurisdictionLaws')),
             'prison': bool(v.get('isPrison')), 'source': rel(chemin)}
        r['interdits'] = [m for m in (marchandise(x) for x in v.get('prohibitedGoods') or []) if m]
        controles = []
        for c in v.get('controlledSubstanceClasses') or []:
            noms = [m for m in (marchandise(x) for x in c.get('commodities') or []) if m]
            if noms:
                controles.append({'marchandises': noms, 'max_scu': valeur(c.get('maxPossessionSCU'))})
        r['controles'] = controles
        if valeur(v.get('maxStolenGoodsPossessionSCU')) is not None:
            r['vol_max_scu'] = v['maxStolenGoodsPossessionSCU']
        fourriere = []
        for i in v.get('impoundingDefinitions') or []:
            i_en, i_fr = texte(i.get('name'))
            if i_en:
                fourriere.append({'nom': i_en, 'nom_fr': i_fr, 'duree_s': i.get('impoundingTimeSeconds'), 'amende_uec': i.get('impoundingFineUEC')})
        r['fourriere'] = fourriere
        r['infractions'] = sorted({identifiant(p) for p in (ref_vers_chemin(i.get('definition')) for i in v.get('infractions') or []) if p and identifiant(p) in infractions})
        juridictions[r['id']] = r

sortie = {
    'meta': {'version_jeu': VERSION, 'lu_le': datetime.date.today().isoformat(), 'confiance': 'haute',
             'source': 'DataCore du jeu (Data.p4k), extrait par StarBreaker ; script atelier/encyclopedie/extraire_loi.py',
             'notes': ['Montants des amendes non extraits : leur calcul n\'est pas écrit de façon sûre dans les fiches.',
                       'Une juridiction qui suit son parent applique aussi les interdits de celui-ci.']},
    'infractions': infractions, 'juridictions': juridictions,
}
with open(SORTIE, 'w', encoding='utf-8') as f:
    json.dump(sortie, f, ensure_ascii=False, separators=(',', ':'))
print(len(infractions), 'infractions ;', len(juridictions), 'juridictions')
