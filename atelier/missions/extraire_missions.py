"""Extrait du DataCore (JSON produit par StarBreaker) les plans de fabrication, les contrats qui
donnent un plan ou un objet, les échelles de réputation et les échanges de Wikelo.
Usage : python -I extraire_missions.py <dossier 5.0-json> <dossier 5.0-brut> <sortie.json> <version_jeu>

Un plan (« blueprint ») est donné par un lot : le contrat tire un plan dans le lot. Un
sous-contrat ou un contrat sans récompense propre hérite de son parent. Les contrats marqués
« notForRelease » ou « workInProgress » sont écartés. Les textes de description du jeu ne sont
pas repris, seulement les noms et les valeurs."""
import datetime
import glob
import json
import os
import re
import sys

JSON_DIR, BRUT_DIR, SORTIE, VERSION = sys.argv[1:5]
REC = os.path.join(JSON_DIR, 'libs', 'foundry', 'records')


# --- Lecture -----------------------------------------------------------------------------------
def lire_ini(langue):
    d = {}
    chemin = os.path.join(BRUT_DIR, 'Data', 'Localization', langue, 'global.ini')
    with open(chemin, encoding='utf-8-sig', errors='replace') as f:
        for ligne in f:
            if '=' in ligne:
                k, v = ligne.rstrip('\r\n').split('=', 1)
                d[k.split(',')[0].lower()] = v.replace('\u00a0', ' ').strip()
    return d


LOC_EN = lire_ini('english')
LOC_FR = lire_ini('french_(france)')


def noms(cle):
    """(nom anglais, nom français s'il existe et diffère) pour une clé « @... »."""
    if not cle or not cle.startswith('@'):
        return None, None
    k = cle[1:].lower()
    en, fr = LOC_EN.get(k), LOC_FR.get(k)
    en = en if en and not en.startswith(('<=', '@')) else None
    fr = fr if fr and not fr.startswith('!') else None  # « ! … TRANSLATION NOT FOUND … ! »
    return en, (fr if fr and fr != en else None)


_cache = {}


def fiche(ref):
    """Enregistrement pointé par « file://…/records/<chemin> », ou None s'il n'existe pas."""
    if not ref or 'records/' not in ref:
        return None
    chemin = ref.split('records/', 1)[1]
    if chemin not in _cache:
        complet = os.path.join(REC, *chemin.split('/'))
        if os.path.exists(complet):
            with open(complet, encoding='utf-8') as f:
                _cache[chemin] = json.load(f)
        else:
            _cache[chemin] = None
    return _cache[chemin]


def valeur(ref):
    f = fiche(ref)
    return f['_RecordValue_'] if f else {}


def cle_de(ref):
    """« …/reputationscope_guild.json » -> « reputationscope_guild »."""
    return ref.rsplit('/', 1)[-1][:-5] if ref else None


def ajouter(d, **champs):
    """Ajoute seulement les champs renseignés : le paquet reste petit."""
    for k, v in champs.items():
        if v not in (None, [], {}, ''):
            d[k] = v
    return d


# --- Objets ------------------------------------------------------------------------------------
_objets = {}


def objet(ref):
    """Nom, type et taille d'une entité (arme, armure, composant, vaisseau, matériau)."""
    if ref in _objets:
        return _objets[ref]
    o = {'classe': cle_de(ref)}
    for c in valeur(ref).get('Components') or []:
        if not isinstance(c, dict):
            continue
        a = c.get('AttachDef')
        if a:
            en, fr = noms((a.get('Localization') or {}).get('Name'))
            if en and 'nom' not in o:
                ajouter(o, nom=en, nom_fr=fr)
            ajouter(o, type=a.get('Type'), sous_type=a.get('SubType'), taille=a.get('Size'), grade=a.get('Grade'))
            fab = noms((valeur(a.get('Manufacturer')).get('Localization') or {}).get('Name'))[0]
            ajouter(o, fabricant=fab)
        if c.get('vehicleName'):
            en, fr = noms(c['vehicleName'])
            if en:
                ajouter(o, nom=en, nom_fr=fr)
            o['vaisseau'] = True
    _objets[ref] = o
    return o


def nom_court(o, **plus):
    return ajouter({'nom': o.get('nom') or o['classe']}, nom_fr=o.get('nom_fr'), **plus)


# --- Plans -------------------------------------------------------------------------------------
RESSOURCES = {}


def indexer_ressources(x):
    if isinstance(x, dict):
        if x.get('_Type_') == 'ResourceType' and x.get('displayName') and x.get('_RecordId_'):
            RESSOURCES[x['_RecordId_']] = (x['_RecordName_'].split('.', 1)[1], noms(x['displayName']))
        for v in x.values():
            indexer_ressources(v)
    elif isinstance(x, list):
        for v in x:
            indexer_ressources(v)


indexer_ressources(fiche('records/resourcetypedatabase/resourcetypedatabase.json'))
PROPRIETES = {}
AUTRES_COUTS = set()


def propriete(ref):
    k = cle_de(ref)
    if k not in PROPRIETES:
        en, fr = noms(valeur(ref).get('propertyName'))
        PROPRIETES[k] = ajouter({'nom': en or k}, nom_fr=fr)
    return k


def option(c):
    t = c['_Type_']
    if t == 'CraftingCost_Resource':
        ident, (en, fr) = RESSOURCES[c['resource']['_RecordId_']]
        q = c['quantity']
        scu = q.get('standardCargoUnits')
        if scu is None and 'centiSCU' in q:
            scu = q['centiSCU'] / 100
        if scu is None:
            AUTRES_COUTS.add(q['_Type_'])
        return ajouter({'nom': en or ident}, nom_fr=fr, scu=round(scu, 6) if scu else None,
                       qualite_min=c.get('minQuality') or None)
    if t == 'CraftingCost_Item':
        return nom_court(objet(c['entityClass']), quantite=c.get('quantity'), qualite_min=c.get('minQuality') or None)
    AUTRES_COUTS.add(t)
    return None


def effets(c):
    sortie = []
    for ctx in filter(None, c.get('context') or []):
        for m in filter(None, (ctx.get('gameplayPropertyModifiers') or {}).get('gameplayPropertyModifiers') or []):
            for p in filter(None, m.get('valueRanges') or []):
                genre = p['_Type_'].replace('CraftingGameplayPropertyModifierValueRange_', '')
                if 'modifierAtStart' in p:
                    a, b, mode = p['modifierAtStart'], p['modifierAtEnd'], 'x'
                else:
                    nombres = [v for k, v in p.items() if 'AtStart' in k or 'AtEnd' in k]
                    if len(nombres) != 2:
                        AUTRES_COUTS.add('effet ' + genre)
                        continue
                    a, b, mode = nombres[0], nombres[1], '+'
                sortie.append([propriete(m['gameplayPropertyRecord']), mode, p['startQuality'], p['endQuality'], a, b])
    return sortie


def emplacements(cout):
    """Emplacements d'une recette : chaque emplacement demande `choisir` options parmi `options`."""
    if not cout:
        return []
    if cout['_Type_'] != 'CraftingCost_Select':
        o = option(cout)
        return [{'options': [o]}] if o else []
    enfants = cout.get('options') or []
    if any(e['_Type_'] == 'CraftingCost_Select' for e in enfants):
        r = []
        for e in enfants:
            r += emplacements(e)
        return r
    en, fr = noms((cout.get('nameInfo') or {}).get('displayName'))
    return [ajouter({}, nom=en, nom_fr=fr, options=[o for o in map(option, enfants) if o],
                    choisir=cout.get('count') if cout.get('count', 1) < len(enfants) else None, effets=effets(cout))]


BASE_PLANS = os.path.join(REC, 'crafting', 'blueprints', 'crafting')
depart = {cle_de(r) for r in (valeur('records/crafting/globalparams/craftingglobalparams.json')
                              .get('defaultBlueprintSelection') or {}).get('blueprintRecords') or []}
plans, index_plan = [], {}
for chemin in sorted(glob.glob(os.path.join(BASE_PLANS, '**', '*.json'), recursive=True)):
    relatif = os.path.relpath(chemin, REC).replace(os.sep, '/')
    bp = valeur('records/' + relatif).get('blueprint') or {}
    ref = (bp.get('processSpecificData') or {}).get('entityClass')
    if not ref or not bp.get('tiers'):
        continue
    o = objet(ref)
    couts = ((bp['tiers'][0].get('recipe') or {}).get('costs')) or {}
    t = couts.get('craftTime') or {}
    ident = os.path.basename(chemin)[:-5]
    p = ajouter({'id': ident, 'nom': o.get('nom') or o['classe']}, nom_fr=o.get('nom_fr'),
                sans_nom=None if o.get('nom') else True, fabricant=o.get('fabricant'), type=o.get('type'),
                sous_type=o.get('sous_type'), taille=o.get('taille'), grade=o.get('grade'),
                famille='/'.join(relatif.split('/')[3:-1]),
                duree_s=round(t.get('days', 0) * 86400 + t.get('hours', 0) * 3600 + t.get('minutes', 0) * 60
                              + t.get('seconds', 0)),
                depart=True if ident in depart else None,
                recette=emplacements(couts.get('mandatoryCost')))
    n = (couts.get('mandatoryCost') or {}).get('count')
    if n and n < len(p.get('recette', [])):
        p['choisir_emplacements'] = n  # le jeu n'en demande que `n`, au choix
    index_plan[ident] = len(plans)
    plans.append(p)

# --- Lots de plans, réputation -------------------------------------------------------------------
lots, index_lot = [], {}


def lot(ref):
    k = cle_de(ref)
    if k not in index_lot:
        contenu = [[index_plan[cle_de(r['blueprintRecord'])], r.get('weight', 1)]
                   for r in valeur(ref).get('blueprintRewards') or [] if cle_de(r['blueprintRecord']) in index_plan]
        index_lot[k] = len(lots)
        poids = {p for _, p in contenu}
        lots.append(ajouter({'id': k, 'plans': [i for i, _ in contenu]},
                            poids=[p for _, p in contenu] if len(poids) > 1 else None))
    return index_lot[k]


factions, echelles = {}, {}


def faction(ref):
    k = cle_de(ref)
    if k and k not in factions:
        en, fr = noms(valeur(ref).get('displayName'))
        factions[k] = ajouter({'nom': en or k}, nom_fr=fr, hors_la_loi=True if 'unlawful' in k else None)
    return k


def echelle(ref):
    k = cle_de(ref)
    if k and k not in echelles:
        v = valeur(ref)
        rangs = []
        for r in (v.get('standingMap') or {}).get('standings') or []:
            en, fr = noms(valeur(r).get('displayName'))
            rangs.append(ajouter({'id': cle_de(r), 'nom': en or cle_de(r), 'seuil': valeur(r).get('minReputation', 0)},
                                 nom_fr=fr))
        en, fr = noms(v.get('displayName'))
        echelles[k] = ajouter({'nom': en or v.get('scopeName') or k, 'rangs': sorted(rangs, key=lambda r: r['seuil'])},
                              nom_fr=fr)
    return k


# --- Lieux -------------------------------------------------------------------------------------
def systeme(ref):
    m = re.search(r'/system/([a-z]+)/', ref or '')
    return m.group(1) if m else None


def lieux(prerequis):
    """Systèmes et astres où le contrat est proposé, d'après ses conditions de lieu."""
    s, a = set(), set()
    for p in prerequis:
        if p['_Type_'] == 'ContractPrerequisite_Locality':
            refs = valeur(p['localityAvailable']).get('availableLocations') or []
            s |= {systeme(r) for r in refs}
            astre = next((r for r in refs if cle_de(r).split('.')[-1] == cle_de(p['localityAvailable'])), None)
            if astre and re.search(r'\d$', cle_de(astre)):
                a.add(noms(valeur(astre).get('name'))[0])
        elif p['_Type_'] == 'ContractPrerequisite_Location':
            r = p.get('locationAvailable')
            s.add(systeme(r))
            nom = noms(valeur(r).get('name'))[0] if r else None
            if nom and nom.endswith(' System'):
                s.add(nom[:-7].lower())
            elif nom and not cle_de(r).endswith('star'):
                a.add(nom)
    return s - {None}, a - {None}


# --- Contrats ------------------------------------------------------------------------------------
REUSSITE = 0  # missionResults[0] = mission réussie
regroupes, autres_ids, ecartes = {}, set(), 0
resultats_ignores = {}


def titre_de(params):
    for s in params or []:
        if s.get('param') == 'Title':
            return s.get('value')
    return None


def nettoyer(t):
    """Les titres contiennent des jetons « ~mission(Location) » remplis par le jeu."""
    return re.sub(r'\s+', ' ', re.sub(r'~mission\([^)]*\)', '…', t)).strip() if t else None


def recompenses(resultats):
    plans_, objets_, choix, rep = [], [], [], []
    for r in (resultats or {}).get('contractResults') or []:
        ok = r.get('missionResults')
        if ok and not ok[REUSSITE]:
            continue
        t = r['_Type_']
        if t == 'BlueprintRewards' and r.get('blueprintPool'):
            plans_.append([lot(r['blueprintPool']), round(r.get('chance', 1), 4)])
        elif t == 'ContractResult_Item':
            if r.get('entityClass'):
                objets_.append(nom_court(objet(r['entityClass']), quantite=r.get('amount'),
                                         vaisseau=objet(r['entityClass']).get('vaisseau')))
            else:
                resultats_ignores[t] = r
        elif t == 'ContractResult_ItemsWeighting':
            lots_ = [ajouter({'poids': s.get('weighting', 1)}, objets=[
                nom_court(objet(a['entityClass']), quantite=a.get('amountToAward'),
                          vaisseau=objet(a['entityClass']).get('vaisseau'))
                for a in s.get('awards') or [] if a.get('entityClass')]) for s in r.get('itemAwardStructure') or []]
            if len(lots_) == 1:
                objets_ += lots_[0].get('objets', [])
            elif lots_:
                choix.append(lots_)
        elif t == 'ContractResult_LegacyReputation':
            m = r['contractResultReputationAmounts']
            n = valeur(m.get('reward')).get('reputationAmount')
            if n and m.get('factionReputation'):
                rep.append([faction(m['factionReputation']), echelle(m['reputationScope']), n])
    return plans_, objets_, choix, rep


def ce_que_wikelo_veut(contrat):
    """Objets demandés : les « haulingOrders » du modèle de contrat."""
    voulu = []

    def visiter(x):
        if isinstance(x, dict):
            if re.fullmatch(r'HaulingOrder(Content)?_(EntityClass|Resource)', x.get('_Type_') or ''):
                if x.get('entityClass'):
                    n = max(x.get('minAmount') or 0, x.get('maxAmount') or 0)
                    voulu.append(nom_court(objet(x['entityClass']), quantite=n))
                elif x.get('resource'):
                    ident, (en, fr) = RESSOURCES[x['resource']['_RecordId_']]
                    n = max(x.get('minSCU') or 0, x.get('maxSCU') or 0)
                    voulu.append(ajouter({'nom': en or ident}, nom_fr=fr, scu=n))
            for v in x.values():
                visiter(v)
        elif isinstance(x, list):
            for v in x:
                visiter(v)

    visiter(contrat.get('paramOverrides'))
    if not voulu:
        visiter(valeur(contrat.get('template')))
    return voulu


def rang_requis(contrat, gen, prerequis):
    r = []
    if contrat.get('minStanding') and gen.get('factionReputation'):
        r.append([faction(gen['factionReputation']), echelle(gen['reputationScope']),
                  cle_de(contrat['minStanding']), cle_de(contrat.get('maxStanding'))])
    for p in prerequis:
        if p['_Type_'] == 'ContractPrerequisite_Reputation' and not p.get('exclude') and p.get('factionReputation'):
            r.append([faction(p['factionReputation']), echelle(p['scope']), cle_de(p.get('minStanding')),
                      cle_de(p.get('maxStanding'))])
    for x in r:  # un maximum hors de l'échelle (ex. guilde « 50 » quand elle s'arrête à 5) = pas de maximum
        if x[3] not in [rg['id'] for rg in echelles[x[1]]['rangs']]:
            x[3] = None
    return r


# Scénario qui retient du contenu hors du jeu tant que le serveur ne l'active pas : contrat à confirmer en jeu.
BLOQUEUR = 'contentunblocker_scenario'


def ranger(contrat, gen, fichier, scenarios, parent=None):
    """Range un contrat (ou un sous-contrat, qui hérite de `parent`) dans son groupe."""
    global ecartes
    source = parent or contrat
    scenarios = scenarios + (source.get('required_active_scenarios') or [])
    if source.get('notForRelease') or source.get('workInProgress'):
        ecartes += 1
        return
    propres = contrat.get('additionalPrerequisites') or []
    herites = (parent.get('additionalPrerequisites') or []) if parent else []
    generaux = (gen.get('defaultAvailability') or {}).get('prerequisites') or []
    tous = propres + herites + generaux
    s, a = set(), set()
    for niveau in (propres, herites, generaux):  # le niveau le plus précis l'emporte
        s, a = lieux(niveau)
        if s or a:
            break
    plans_, objets_, choix, rep = recompenses(contrat.get('contractResults') or source.get('contractResults'))
    if not (plans_ or objets_ or choix):
        autres_ids.add(contrat['id'])
        return
    params = (contrat.get('paramOverrides') or contrat).get('stringParamOverrides')
    cle_titre = (titre_de(params) or titre_de((source.get('paramOverrides') or {}).get('stringParamOverrides'))
                 or titre_de((gen.get('contractParams') or {}).get('stringParamOverrides')))
    en, fr = noms(cle_titre)
    crime = next((p for p in tous if p['_Type_'] == 'ContractPrerequisite_CrimeStat'), None)
    suite = any((p.get('requiredCompletedContractTags') or {}).get('tags') for p in tous
                if p['_Type_'] == 'ContractPrerequisite_CompletedContractTags')
    fac = faction(gen.get('factionReputation')) or (rep[-1][0] if rep else None)
    m = ajouter({'titre': nettoyer(en) or source['debugName']}, titre_fr=nettoyer(fr),
                sans_titre=None if en else True, faction=fac, rang=rang_requis(source, gen, tous),
                reputation=rep, plans=plans_, objets=objets_, choix=choix,
                crimestat_max=crime['maxCrimeStat'] if crime else None,
                suite=suite or None,
                evenement=True if {cle_de(x) for x in scenarios} - {BLOQUEUR} else None,
                a_confirmer=True if BLOQUEUR in map(cle_de, scenarios) else None)
    if 'thecollector' in fichier:
        m['wikelo'] = ce_que_wikelo_veut(source)
    k = json.dumps(m, sort_keys=True, ensure_ascii=False)
    g = regroupes.setdefault(k, {**m, 'ids': [], '_s': set(), '_a': set(), 'source': fichier})
    g['ids'].append(contrat['id'])
    g['_s'] |= s
    g['_a'] |= a


for chemin in sorted(glob.glob(os.path.join(REC, 'contracts', 'contractgenerator', '**', '*.json'), recursive=True)):
    relatif = os.path.relpath(chemin, REC).replace(os.sep, '/')
    doc = valeur('records/' + relatif)
    for gen in doc.get('generators') or []:
        if gen.get('notForRelease') or gen.get('workInProgress'):
            ecartes += 1
            continue
        ev = (doc.get('required_active_scenarios') or []) + (gen.get('required_active_scenarios') or [])
        for liste in ('introContracts', 'contracts', 'legacyContracts'):
            for c in gen.get(liste) or []:
                ranger(c, gen, relatif, ev)
                for sc in c.get('subContracts') or []:
                    ranger(sc, gen, relatif, ev, parent=c)

# --- Récompenses d'événement (paliers de points) --------------------------------------------------
evenements = []
for chemin in sorted(glob.glob(os.path.join(REC, 'contracts', 'contractscenarios', '*.json'))
                     + glob.glob(os.path.join(REC, 'missionscenarios', '*scenarioprogress*.json'))):
    relatif = os.path.relpath(chemin, REC).replace(os.sep, '/')
    for t in valeur('records/' + relatif).get('factionRewardTiers') or []:
        en, fr = noms(valeur(t.get('faction')).get('displayName') or valeur(t.get('faction')).get('name'))
        paliers = [{'points': r['minPoints'], 'lots': [lot(b) for b in r['blueprintPool'] if cle_de(b)]}
                   for g in t.get('tierProgressions') or [] for r in g.get('tierRewards') or [] if r.get('blueprintPool')]
        if paliers:
            evenements.append(ajouter({'id': os.path.basename(chemin)[:-5], 'camp': en or cle_de(t.get('faction'))},
                                      camp_fr=fr, paliers=paliers))

contrats, wikelo = [], []
for g in regroupes.values():
    s, a = g.pop('_s'), g.pop('_a')
    ajouter(g, systemes=sorted(s), astres=sorted(a))
    (wikelo if 'wikelo' in g else contrats).append(g)
contrats.sort(key=lambda c: (c.get('faction') or '', c['titre'], c['ids'][0]))
wikelo.sort(key=lambda c: (c['titre'], c['ids'][0]))

entete = {
    'version_jeu': VERSION,
    'lu_le': datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'),
    'source': 'datacore-local',
    'confiance': 'haute',
}
corps = {'proprietes': PROPRIETES, 'factions': factions, 'echelles': echelles, 'plans': plans, 'lots': lots,
         'contrats': contrats, 'wikelo': wikelo, 'evenements': evenements, 'sans_recompense': sorted(autres_ids)}


def compact(x):
    return json.dumps(x, ensure_ascii=False, separators=(',', ':'))


# Un enregistrement par ligne : fichier petit, et différences lisibles d'un patch à l'autre.
with open(SORTIE, 'w', encoding='utf-8', newline='\n') as f:
    f.write('{\n')
    for k, v in entete.items():
        f.write(f'"{k}":{compact(v)},\n')
    blocs = []
    for k, v in corps.items():
        if isinstance(v, dict):
            blocs.append(f'"{k}":{{\n' + ',\n'.join(f'{compact(a)}:{compact(b)}' for a, b in v.items()) + '\n}')
        else:
            blocs.append(f'"{k}":[\n' + ',\n'.join(map(compact, v)) + '\n]')
    f.write(',\n'.join(blocs) + '\n}\n')

donnes = {i for c in contrats for l, _ in c.get('plans', []) for i in lots[l]['plans']}
print(len(plans), 'plans,', sum('sans_nom' in p for p in plans), 'sans nom,', sum('recette' not in p for p in plans),
      'sans recette,', len(donnes), 'donnés par un contrat')
print(len(contrats), 'groupes de contrats,', sum(len(c['ids']) for c in contrats), 'contrats,',
      sum('sans_titre' in c for c in contrats), 'sans titre,', len(autres_ids), 'sans plan ni objet,', ecartes, 'écartés')
print(len(wikelo), 'échanges Wikelo,', sum(not w['wikelo'] for w in wikelo), 'sans demande lue')
print('événements :', compact(evenements)[:900])
print('non gérés :', AUTRES_COUTS, {k: str(v)[:600] for k, v in resultats_ignores.items()})
