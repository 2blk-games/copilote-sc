"""Extrait du DataCore (JSON produit par StarBreaker) les contrats de transport de fret et les lieux
entre lesquels le jeu peut les faire aller.
Usage : python -I extraire_livraisons.py <dossier json> <dossier brut> <dossier de sortie> <version_jeu>
Écrit livraisons.json.

Ce que les fichiers disent : pour chaque contrat, des conditions sur le lieu de départ et le lieu d'arrivée
(étiquettes du lieu, marchandises qu'il produit ou consomme, calibre des caisses). Le script applique ces
conditions aux lieux de mission du jeu et garde les lieux qui conviennent. Le trajet réel est tiré par le
serveur parmi eux quand le contrat est proposé : il n'est pas dans les fichiers, la paie non plus.
Les avant-postes n'ont pas d'étiquette d'astre : elle est déduite du nom de leur fichier (« stanton1a »)."""
import datetime
import glob
import json
import os
import re
import sys

JSON_DIR, BRUT_DIR, SORTIE, VERSION = sys.argv[1:5]
REC = os.path.join(JSON_DIR, 'libs', 'foundry', 'records')
# En dessous, le départ et l'arrivée sont forcément sur le même astre.
MEME_ASTRE_KM = 5000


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
    if not v or 'PLACEHOLDER' in v.upper() or v[0] in '@!<' or v.upper().startswith('LOC_'):
        return None
    return v.replace('\\n', '\n').strip()


def ref(chemin):
    if not isinstance(chemin, str) or 'records/' not in chemin:
        return None
    return chemin.split('records/', 1)[1]


def charger(rel):
    with open(os.path.join(REC, rel), encoding='utf-8') as f:
        return json.load(f)


# ── Étiquettes ────────────────────────────────────────────────────────────────
NOM_TAG, PARENT = {}, {}


def marcher(t, parent=None):
    NOM_TAG[t['_RecordId_']] = t['tagName']
    PARENT[t['_RecordId_']] = parent
    for c in t.get('children') or []:
        marcher(c, t['_RecordId_'])


for racine in charger('tagdatabase/tagdatabase.tagdatabase.json')['_RecordValue_']['tags']:
    marcher(racine)


def tid(x):
    if isinstance(x, dict):
        return x.get('_RecordId_')
    return x.split('Tag.')[-1] if isinstance(x, str) else None


def chemin_tag(i):
    r = []
    while i:
        r.append(NOM_TAG.get(i, '?'))
        i = PARENT.get(i)
    return '/'.join(reversed(r))


PAR_CHEMIN = {chemin_tag(i): i for i in NOM_TAG}
SYSTEMES = {}  # nom d'astre en minuscules -> ids de l'étiquette et de ses ancêtres sous System
RACINE_SYS = 'Missions/LocationType/System'
for c, i in PAR_CHEMIN.items():
    if c.startswith(RACINE_SYS + '/'):
        ids, j = [], i
        while j and chemin_tag(j) != RACINE_SYS:
            ids.append(j)
            j = PARENT.get(j)
        SYSTEMES[NOM_TAG[i].lower()] = ids
ASTRE = re.compile(r'(stanton|pyro|nyx)_?(\d)([a-f])?(?![a-z0-9])')

# ── Lieux de mission ──────────────────────────────────────────────────────────
lieux = []
for f in sorted(glob.glob(os.path.join(REC, 'missiondata', 'pu_locations', '**', '*.json'), recursive=True)):
    rel = os.path.relpath(f, REC).replace('\\', '/')
    with open(f, encoding='utf-8') as fh:
        ld = json.load(fh)['_RecordValue_']['locationData']
    if ld.get('disabled'):
        continue
    general = {tid(t) for t in (ld.get('generalTags') or {}).get('tags') or []}
    produit = {tid(t) for t in (ld.get('producesTags') or {}).get('positiveTags') or []}
    consomme = {tid(t) for t in (ld.get('consumesTags') or {}).get('positiveTags') or []}
    if not produit and not consomme:
        continue
    cle = rel.split('templates/', 1)[1][:-5]
    astre, deduit = None, False
    chemins = {chemin_tag(t) for t in general}
    sous_systeme = sorted((c for c in chemins if c.startswith(RACINE_SYS + '/')), key=len)
    if sous_systeme:
        astre = sous_systeme[-1].split('/')[-1]
    else:
        m = ASTRE.search(os.path.basename(cle).lower())
        if m and (m.group(1) + m.group(2) + (m.group(3) or '')) in SYSTEMES:
            astre = m.group(1).capitalize() + m.group(2) + (m.group(3) or '')
            general |= set(SYSTEMES[astre.lower()])
            deduit = True
    variantes = [v.get('string') for v in (ld.get('stringVariants') or {}).get('variants') or []]
    nom = next((texte(v, LOC_EN) for v in variantes if texte(v, LOC_EN)), None)
    if not nom:
        continue  # modèle générique (« un avant-poste minier de Hurston ») : pas un lieu précis
    nom_fr = next((texte(v, LOC_FR) for v in variantes if texte(v, LOC_FR)), None)
    lieux.append({
        'cle': cle, 'general': general, 'produit': produit, 'consomme': consomme,
        'fiche': {'id': cle, 'nom': nom, **({'nom_fr': nom_fr} if nom_fr and nom_fr != nom else {}),
                  'genre': cle.split('/')[0], 'astre': astre, **({'astre_deduit': True} if deduit else {}),
                  'source': rel},
    })


def convient(cond, lieu):
    ens = {'General': lieu['general'], 'Produces': lieu['produit'], 'Consumes': lieu['consomme']}.get(cond.get('tagType'))
    if ens is None:
        return True
    for terme in cond.get('tagSearch') or []:
        pos = [tid(t) for t in terme.get('positiveTags') or []]
        neg = [tid(t) for t in terme.get('negativeTags') or []]
        if all(t in ens for t in pos) and not any(t in ens for t in neg):
            return True
    return not cond.get('tagSearch')


# ── Contrats ──────────────────────────────────────────────────────────────────
JETON = re.compile(r'~mission\(([^)|]+)[^)]*\)')


def proprietes(props):
    """Sépare les lieux (départs, arrivées) des textes (calibre, trajet, rang…)."""
    textes, departs, arrivees, marchandises, rayon = {}, [], [], set(), None
    for p in props or []:
        v = p.get('value') or {}
        jeton = p.get('extendedTextToken') or ''
        if v.get('_Type_') == 'MissionPropertyValue_HaulingOrders':
            for ordre in v.get('haulingOrderContent') or []:
                nom = ((ordre.get('resource') or {}).get('_RecordName_') or '').split('.')[-1] if isinstance(ordre.get('resource'), dict) else ''
                if nom:
                    marchandises.add(nom)
                    if ordre.get('minSCU'):
                        textes.setdefault('_scu', 0)
                        textes['_scu'] += ordre['minSCU']
        if v.get('_Type_') == 'MissionPropertyValue_StringHash':
            opts = v.get('options') or []
            if opts:
                textes[jeton] = opts[0].get('textId')
        elif v.get('_Type_') == 'MissionPropertyValue_Location':
            variable = (p.get('missionVariableName') or '') + ' ' + jeton
            conds = [c for c in v.get('matchConditions') or [] if c.get('_Type_') == 'DataSetMatchCondition_TagSearch']
            for c in v.get('matchConditions') or []:
                if c.get('_Type_') == 'DataSetMatchCondition_ExcludeDistantLocationsDef':
                    rayon = c.get('exclusionRangeKm') if rayon is None else min(rayon, c.get('exclusionRangeKm'))
            for c in conds:
                if c.get('tagType') in ('Produces', 'Consumes'):
                    for terme in c.get('tagSearch') or []:
                        for t in terme.get('positiveTags') or []:
                            ch = chemin_tag(tid(t))
                            if ch.startswith('Commodity/'):
                                marchandises.add(ch.split('/')[-1])
            pool = [i for i, l in enumerate(lieux) if all(convient(c, l) for c in conds)] if conds else []
            if re.search(r'pick', variable, re.I):
                departs.append(pool)
            elif re.search(r'drop|deliver|destination', variable, re.I):
                arrivees.append(pool)
    return textes, departs, arrivees, sorted(marchandises), rayon


def chaines(o):
    if isinstance(o, dict):
        for v in o.values():
            yield from chaines(v)
    elif isinstance(o, list):
        for v in o:
            yield from chaines(v)
    elif isinstance(o, str):
        yield o


ORGANISATIONS = {}


def organisation(rel):
    """Nom anglais et français d'une organisation : le premier texte du jeu trouvé dans sa fiche."""
    if rel not in ORGANISATIONS:
        nom = (None, None)
        try:
            for chaine in chaines(charger(rel.lower())['_RecordValue_']):
                if texte(chaine, LOC_EN):
                    nom = (texte(chaine, LOC_EN), texte(chaine, LOC_FR))
                    break
        except FileNotFoundError:
            pass
        ORGANISATIONS[rel] = nom
    return ORGANISATIONS[rel]


def titre(cle, textes, table):
    t = texte(cle, table)
    if not t:
        return None
    t = JETON.sub(lambda m: texte(textes.get(m.group(1)), table) or '', t)
    return re.sub(r'\s+', ' ', t).strip(' -:|')


def scu(cle):
    m = re.search(r'(\d+)\s*SCU', cle or '', re.I)
    return int(m.group(1)) if m else None


contrats, vus, ecartes = [], set(), 0
MODELES = {}


def modele(rel):
    if rel not in MODELES:
        try:
            MODELES[rel] = charger(rel.lower())['_RecordValue_']
        except FileNotFoundError:
            MODELES[rel] = None
    return MODELES[rel]


def fusion(base, ajouts):
    """Les propriétés du modèle, remplacées par celles du contrat qui portent le même nom."""
    cle = lambda p: (p.get('missionVariableName') or '', p.get('extendedTextToken') or '')
    d = {cle(p): p for p in base or []}
    d.update({cle(p): p for p in ajouts or []})
    return list(d.values())


def ajouter(ident, nom_interne, cle_titre, props, donneur_cle, hors_la_loi, zone, source, faction=None):
    global ecartes
    textes, departs, arrivees, marchandises, rayon = proprietes(props)
    if not departs or not arrivees or not all(departs) or not all(arrivees):
        ecartes += 1
        return
    meme_astre = rayon is not None and rayon <= MEME_ASTRE_KM
    if meme_astre:
        # Départ et arrivée sur le même astre : on ne garde de chaque côté que les astres présents de l'autre.
        astres_d = {lieux[i]['fiche']['astre'] for p in departs for i in p}
        astres_a = {lieux[i]['fiche']['astre'] for p in arrivees for i in p}
        communs = (astres_d & astres_a) - {None}
        if communs:
            departs = [[i for i in p if lieux[i]['fiche']['astre'] in communs] for p in departs]
            arrivees = [[i for i in p if lieux[i]['fiche']['astre'] in communs] for p in arrivees]
    org = organisation(faction) if faction else (None, None)
    fiche = {
        'id': ident,
        'nom_interne': nom_interne,
        'titre': titre(cle_titre, textes, LOC_EN) or nom_interne,
        'donneur': texte(donneur_cle, LOC_EN) or org[0],
        'marchandises': marchandises,
        'calibre': texte(textes.get('CargoGradeToken'), LOC_EN),
        'trajet': texte(textes.get('CargoRouteToken'), LOC_EN),
        'rang': texte(textes.get('ReputationRank'), LOC_EN),
        'scu_max_caisse': scu(textes.get('MissionMaxSCUSize')),
        'scu_total': textes.get('_scu'),
        'hors_la_loi': hors_la_loi,
        'zone': os.path.basename(zone)[:-5].replace('starmapobject.', '') if zone else None,
        'departs': departs,
        'arrivees': arrivees,
        'meme_astre': meme_astre,
        'rayon_km': rayon,
        'source': source,
    }
    for cle_fr, valeur in (('titre_fr', titre(cle_titre, textes, LOC_FR)), ('donneur_fr', texte(donneur_cle, LOC_FR) or org[1]),
                           ('calibre_fr', texte(textes.get('CargoGradeToken'), LOC_FR)), ('trajet_fr', texte(textes.get('CargoRouteToken'), LOC_FR)),
                           ('rang_fr', texte(textes.get('ReputationRank'), LOC_FR))):
        if valeur and valeur != fiche.get(cle_fr[:-3]):
            fiche[cle_fr] = valeur
    contrats.append({k: v for k, v in fiche.items() if v not in (None, False, [])})


for f in sorted(glob.glob(os.path.join(REC, 'contracts', 'contractgenerator', '**', '*.json'), recursive=True)):
    rel = os.path.relpath(f, REC).replace('\\', '/')
    with open(f, encoding='utf-8') as fh:
        brut = fh.read()
    if 'haulcargo' not in brut.lower():
        continue
    for gen in json.loads(brut)['_RecordValue_'].get('generators') or []:
        if gen.get('notForRelease') or gen.get('workInProgress'):
            continue
        # Ancienne forme : le contrat renvoie à une fiche de mission.
        for c in gen.get('legacyContracts') or []:
            courtier = ref(c.get('missionBrokerEntry'))
            if not courtier or '/cargo/' not in courtier.lower() or c.get('notForRelease') or c.get('workInProgress') or c['id'] in vus:
                continue
            vus.add(c['id'])
            try:
                m = charger(courtier.lower())['_RecordValue_']
            except FileNotFoundError:
                ecartes += 1
                continue
            if m.get('notForRelease'):
                continue
            ajouter(c['id'], c.get('debugName'), m.get('title'), m.get('properties'), m.get('missionGiver'),
                    not m.get('lawfulMission', True), ref(m.get('locationMissionAvailable')), courtier.lower())
        # Nouvelle forme : un modèle de contrat, dont le contrat remplace des propriétés.
        for c in (gen.get('contracts') or []) + (gen.get('introContracts') or []):
            gabarit = ref(c.get('template'))
            if not gabarit or 'haulcargo' not in gabarit.lower() or c.get('notForRelease') or c.get('workInProgress') or c['id'] in vus:
                continue
            vus.add(c['id'])
            t = modele(gabarit)
            if not t or t.get('notForRelease'):
                ecartes += 1
                continue
            surcharges = c.get('paramOverrides') or {}
            cle_titre = next((x.get('value') for x in surcharges.get('stringParamOverrides') or [] if x.get('param') == 'Title'), None)
            ajouter(c['id'], c.get('debugName'), cle_titre, fusion(t.get('contractProperties'), surcharges.get('propertyOverrides')), None,
                    bool((t.get('contractDisplayInfo') or {}).get('illegal')), None, rel + ' · ' + gabarit.lower(),
                    faction=ref(gen.get('factionReputation')))

# On ne garde que les lieux qui servent, renumérotés.
utiles = sorted({i for c in contrats for cote in ('departs', 'arrivees') for p in c[cote] for i in p})
rang = {ancien: nouveau for nouveau, ancien in enumerate(utiles)}
for c in contrats:
    for cote in ('departs', 'arrivees'):
        c[cote] = [[rang[i] for i in p] for p in c[cote]]

sortie = {
    'version_jeu': VERSION,
    'lu_le': datetime.datetime.now(datetime.timezone.utc).isoformat(timespec='seconds'),
    'source': 'datacore-local',
    'confiance': 'moyenne',
    'remarque': "Lieux possibles d'après les conditions du contrat. Le trajet réel est tiré par le serveur ; la paie n'est pas dans les fichiers. "
                "L'astre des avant-postes est déduit du nom de leur fichier (astre_deduit).",
    'lieux': [lieux[i]['fiche'] for i in utiles],
    'contrats': contrats,
}
os.makedirs(SORTIE, exist_ok=True)
with open(os.path.join(SORTIE, 'livraisons.json'), 'w', encoding='utf-8') as f:
    json.dump(sortie, f, ensure_ascii=False, separators=(',', ':'))
print(f'{len(contrats)} contrats, {len(utiles)} lieux, {ecartes} contrats écartés (lieu de départ ou d\'arrivée introuvable)')
