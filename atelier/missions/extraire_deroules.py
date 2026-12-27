"""Extrait du DataCore (JSON produit par StarBreaker) le déroulé des contrats : ce que chaque contrat
fait faire, les objets ou matières qu'il demande et les lieux où les livrer quand ils sont fixes.
Usage : python -I extraire_deroules.py <dossier 5.0-json> <dossier 5.0-brut> <sortie.json> <version_jeu>

Ce que les fichiers disent : les demandes (objet exact et quantité), les conditions sur le lieu de
livraison, et la suite des modules de mission. Ce qu'ils ne disent pas : le lieu tiré par le serveur quand
le contrat est proposé, et le texte exact des objectifs écrits dans un module (seul son nom est lu ici).
Les textes de présentation ne sont pas repris : seule leur clé l'est, l'app les lit dans la langue du
joueur, sur son PC."""
import datetime
import glob
import json
import os
import re
import sys

JSON_DIR, BRUT_DIR, SORTIE, VERSION = sys.argv[1:5]
REC = os.path.join(JSON_DIR, 'libs', 'foundry', 'records')
MAX_LIEUX = 6  # au-delà, le serveur tire le lieu : une liste n'aiderait pas


def lire_ini(langue):
    d = {}
    with open(os.path.join(BRUT_DIR, 'Data', 'Localization', langue, 'global.ini'), encoding='utf-8-sig', errors='replace') as f:
        for ligne in f:
            if '=' in ligne:
                k, v = ligne.rstrip('\r\n').split('=', 1)
                d[k.split(',')[0].strip().lower()] = v.replace('\u00a0', ' ').strip()
    return d


LOC_EN, LOC_FR = lire_ini('english'), lire_ini('french_(france)')


def noms(cle):
    if not isinstance(cle, str) or not cle.startswith('@'):
        return None, None
    k = cle[1:].lower()
    en, fr = LOC_EN.get(k), LOC_FR.get(k)
    en = en if en and en[0] not in '<@' and 'PLACEHOLDER' not in en.upper() else None
    fr = fr if fr and fr[0] not in '!<@' else None
    return en, (fr if fr != en else None)


_cache = {}


def valeur(ref):
    if not isinstance(ref, str) or 'records/' not in ref:
        return {}
    rel = ref.split('records/', 1)[1]
    if rel not in _cache:
        chemin = os.path.join(REC, *rel.split('/'))
        if os.path.exists(chemin):
            with open(chemin, encoding='utf-8') as f:
                _cache[rel] = json.load(f)
        else:
            _cache[rel] = None
    return (_cache[rel] or {}).get('_RecordValue_') or {}


def ident(ref):
    valeur(ref)
    return (_cache.get(ref.split('records/', 1)[1]) or {}).get('_RecordId_')


def cle_de(ref):
    return ref.rsplit('/', 1)[-1][:-5] if ref else None


def plein(**champs):
    return {k: v for k, v in champs.items() if v not in (None, [], {}, '', False)}


# --- Objets et matières -------------------------------------------------------------------------
def nom_objet(ref):
    """Nom anglais, nom français officiel et clé : l'app relit la clé dans la traduction installée."""
    for c in valeur(ref).get('Components') or []:
        if isinstance(c, dict):
            for cle in (c.get('vehicleName'), (((c.get('AttachDef') or {}).get('Localization')) or {}).get('Name')):
                en, fr = noms(cle)
                if en:
                    return en, fr, cle[1:]
    return None, None, None


RESSOURCES = {}


def indexer(x):
    if isinstance(x, dict):
        if x.get('_Type_') == 'ResourceType' and x.get('displayName') and x.get('_RecordId_'):
            RESSOURCES[x['_RecordId_']] = (x['_RecordName_'].split('.', 1)[1], noms(x['displayName']))
        for v in x.values():
            indexer(v)
    elif isinstance(x, list):
        for v in x:
            indexer(v)


with open(os.path.join(REC, 'resourcetypedatabase', 'resourcetypedatabase.json'), encoding='utf-8') as _f:
    indexer(json.load(_f))


def demandes(ordres):
    """Demandes d'un contrat, et vrai s'il transporte aussi des objets que la mission fournit."""
    sortie, fournis = [], False
    for o in ordres or []:
        # « HaulingOrderContent_… » dans le contrat, « HaulingOrder_… » dans l'objectif du modèle : même forme.
        t = re.sub(r'^HaulingOrder(Content)?_', '', o.get('_Type_') or '')
        n = max(o.get('minAmount') or 0, o.get('maxAmount') or 0)
        if t == 'EntityClass' and o.get('entityClass'):
            en, fr, cle = nom_objet(o['entityClass'])
            sortie.append(plein(objet=ident(o['entityClass']), nom=en or cle_de(o['entityClass']), nom_fr=fr, cle_nom=cle, quantite=n))
        elif t == 'Resource' and o.get('resource'):
            interne, (en, fr) = RESSOURCES[o['resource']['_RecordId_']]
            sortie.append(plein(matiere=interne, nom=en or interne, nom_fr=fr, scu=max(o.get('minSCU') or 0, o.get('maxSCU') or 0)))
        elif t == 'EntityClasses' and o.get('haulingEntityClasses'):
            v = valeur(o['haulingEntityClasses'])
            en, fr = noms(v.get('orderDisplayName'))
            famille = [r for r in (v.get('entityClasses') or {}).get('entityClassList') or [] if isinstance(r, str)]
            sortie.append(plein(nom=en or cle_de(o['haulingEntityClasses']), nom_fr=fr, quantite=n, famille=sorted(filter(None, map(ident, famille)))))
        elif t == 'Or':
            options = [demandes(p.get('orders'))[0] for p in o.get('options') or []]
            sortie.append(plein(au_choix=[p for p in options if p]))
        elif t == 'MissionItem':
            fournis = True
    return sortie, fournis


# --- Lieux de livraison ---------------------------------------------------------------------------
LIEUX = []
for _f in sorted(glob.glob(os.path.join(REC, 'missiondata', 'pu_locations', '**', '*.json'), recursive=True)):
    with open(_f, encoding='utf-8') as _h:
        _d = json.load(_h)['_RecordValue_']['locationData']
    if not _d.get('disabled'):
        LIEUX.append(_d)


def tid(x):
    return x.get('_RecordId_') if isinstance(x, dict) else x.split('Tag.')[-1]


def tags(d, champ):
    v = d.get(champ) or {}
    return {tid(t) for t in v.get('tags') or v.get('positiveTags') or [] if t}


CHAMPS = {'General': 'generalTags', 'Produces': 'producesTags', 'Consumes': 'consumesTags'}


def convient(cond, lieu):
    if cond.get('tagType') not in CHAMPS:
        return False
    ens = tags(lieu, CHAMPS[cond['tagType']])
    # Une étiquette vide (null) dans les fiches ne pose aucune condition.
    return any(all(tid(t) in ens for t in s.get('positiveTags') or [] if t) and not any(tid(t) in ens for t in s.get('negativeTags') or [] if t)
               for s in cond.get('tagSearch') or [])


_lieux = {}


def lieux_livraison(v):
    conds = v.get('matchConditions') or []
    if not conds or any(c.get('_Type_') != 'DataSetMatchCondition_TagSearch' for c in conds):
        return []
    k = json.dumps([conds, v.get('minLocationsToFind')], sort_keys=True)
    if k not in _lieux:
        trouves = {}
        for d in LIEUX:
            if all(convient(c, d) for c in conds):
                n = next((x for x in (noms(s.get('string')) for s in (d.get('stringVariants') or {}).get('variants') or []) if x[0]), None)
                trouves[n[0] if n else None] = n
        # Un lieu sans nom est un modèle générique : la liste serait incomplète, on ne la donne pas.
        # Exception : le contrat veut exactement autant de lieux qu'il y en a de nommés (les trois Wikelo).
        generique = None in trouves
        trouves.pop(None, None)
        if len(trouves) > MAX_LIEUX or (generique and not 1 < len(trouves) == v.get('minLocationsToFind')):
            trouves = {}
        _lieux[k] = [plein(nom=n[0], nom_fr=n[1]) for _, n in sorted(trouves.items())]
    return _lieux[k]


def tire(v, lieux):
    """Vrai si le serveur ne retient qu'une partie des lieux possibles."""
    return len(lieux) > (v.get('maxLocationsToFind') or 1)


# --- Contrats ---------------------------------------------------------------------------------------
def fusion(*niveaux):
    d = {}
    for niveau in niveaux:
        for p in niveau or []:
            d[(p.get('missionVariableName') or p.get('extendedTextToken') or '').lower()] = p
    return list(d.values())


def param(nom, *niveaux):
    for n in niveaux:
        for p in (n or {}).get('stringParamOverrides') or []:
            if p.get('param') == nom and p.get('value') and 'LOC_' not in p['value']:
                return p['value']
    return None


def nettoyer(t):
    return re.sub(r'\s+', ' ', re.sub(r'~mission\([^)]*\)', '…', t)).strip() if t else None


UTILES = ('GoToObjective', 'GoToLocation', 'GuideToMissionLocation')
SOURDS = ('InvisibleTimer', 'MissionAIManager', 'RandomChildMissionManager')  # rien à faire pour le joueur
deroules, rang, contrats, sans = [], {}, {}, 0


def lire(c, gen, parent=None):
    global sans
    source = parent or c
    if source.get('notForRelease') or source.get('workInProgress') or c['id'] in contrats:
        return
    propre, herite, general = c.get('paramOverrides') or c, source.get('paramOverrides') or {}, gen.get('contractParams') or {}
    modele = valeur(c.get('template') or source.get('template'))
    props = fusion(modele.get('contractProperties'), general.get('propertyOverrides'), herite.get('propertyOverrides'), propre.get('propertyOverrides'))
    voulu, fournis, a_charger, lieux, lieu_tire = [], False, False, [], False
    for p in props:
        v = p.get('value') or {}
        if v.get('_Type_') == 'MissionPropertyValue_HaulingOrders':
            d, f = demandes(v.get('haulingOrderContent'))
            voulu += d
            fournis = fournis or f
        elif v.get('_Type_') in ('MissionPropertyValue_Locations', 'MissionPropertyValue_Location') and re.search(r'drop', p.get('missionVariableName') or '', re.I):
            possibles = lieux_livraison(v)
            lieux += [x for x in possibles if x not in lieux]
            lieu_tire = lieu_tire or tire(v, possibles)
    modules = []
    for o in modele.get('objectiveTokens') or []:
        h = o.get('objectiveHandler') or {}
        m = os.path.basename(h.get('module') or '')[:-4]
        if h.get('_Type_') == 'ObjectiveHandler_Hauling':
            m = 'Livraison'
            ordres = [x for x in h.get('haulingOrders') or [] if isinstance(x, dict)]
            d, f = demandes(ordres)
            voulu += d
            fournis = fournis or f
            # Un point de chargement : la marchandise attend au départ. Sinon le joueur la trouve lui-même.
            a_charger = a_charger or any(x.get('pickUpLocation') for x in ordres)
        if h.get('_Type_') in ('ObjectiveHandler_Local', 'ObjectiveHandler_NearLocation') and not h.get('disableTravelObjectives') and 'Trajet' not in modules:
            modules.append('Trajet')
        if m and m not in SOURDS and not (m in UTILES and 'Trajet' in modules) and m not in modules:
            modules.append('Trajet' if m in UTILES else m)
    if not voulu and not modules:
        sans += 1
        return
    reglages = modele.get('contractClass') or {}
    fin = reglages.get('autoFinishSettings') or {}
    genre = noms(valeur(herite.get('missionTypeOverride') or general.get('missionTypeOverride') or (modele.get('contractDisplayInfo') or {}).get('type')).get('LocalisedTypeName'))
    cle_titre = param('Title', propre, herite, general)
    cle_texte = param('Description', propre, herite, general)
    en, fr = noms(cle_titre)
    d = plein(titre=nettoyer(en), titre_fr=nettoyer(fr), cle_titre=cle_titre and cle_titre[1:], cle_texte=cle_texte and cle_texte[1:],
              genre=genre[0], genre_fr=genre[1], demandes=voulu, fournis=fournis, a_charger=a_charger, lieux=lieux, lieu_tire=lieu_tire, modules=modules,
              partageable=(reglages.get('additionalParams') or {}).get('canBeShared'),
              echec_crime=fin.get('failIfBecameCriminal'), echec_prison=fin.get('failIfSentToPrison'))
    k = json.dumps(d, sort_keys=True, ensure_ascii=False)
    if k not in rang:
        rang[k] = len(deroules)
        deroules.append(d)
    contrats[c['id']] = rang[k]


for chemin in sorted(glob.glob(os.path.join(REC, 'contracts', 'contractgenerator', '**', '*.json'), recursive=True)):
    with open(chemin, encoding='utf-8') as _h:
        doc = json.load(_h)['_RecordValue_']
    for gen in doc.get('generators') or []:
        if gen.get('notForRelease') or gen.get('workInProgress'):
            continue
        for liste in ('introContracts', 'contracts'):
            for c in gen.get(liste) or []:
                lire(c, gen)
                for sc in c.get('subContracts') or []:
                    lire(sc, gen, parent=c)

entete = {'version_jeu': VERSION, 'lu_le': datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'),
          'source': 'datacore-local', 'confiance': 'haute',
          'remarque': "Demandes et lieux fixes : lus tels quels. « modules » : suite des modules de mission, l'ordre réel peut varier."}
compact = lambda x: json.dumps(x, ensure_ascii=False, separators=(',', ':'))
with open(SORTIE, 'w', encoding='utf-8', newline='\n') as f:
    f.write('{\n' + ''.join(f'"{k}":{compact(v)},\n' for k, v in entete.items()))
    f.write('"deroules":[\n' + ',\n'.join(map(compact, deroules)) + '\n],\n"contrats":{\n')
    f.write(',\n'.join(f'{compact(k)}:{v}' for k, v in sorted(contrats.items())) + '\n}\n}\n')
print(len(contrats), 'contrats,', len(deroules), 'déroulés,', sum('demandes' in d for d in deroules), 'avec demandes,',
      sum('lieux' in d for d in deroules), 'avec lieux fixes,', sans, 'sans rien à dire')
