"""Extrait des fichiers du jeu les astres et les lieux de la carte, avec leurs vraies positions.

Usage : python -I extraire_carte.py <dossier datamining> <sortie.json> <version_jeu>

Le dossier datamining contient trois extractions StarBreaker (voir docs/routine-patch.md) :
  5.0-json/     DataCore en JSON (noms, types, services des lieux)
  5.0-brut/     global.ini anglais et français
  5.0-systemes/ archives Data/ObjectContainers/PU/system/{stanton,pyro,nyx}/*.socpak et leurs
                sous-dossiers lagrangepoints, jumppoints, glaciemRing, keegerbelt (positions)

Règle : un lieu que le jeu cache dans sa propre carte (hideInStarmap) n'est pas exporté, sauf les
points de Lagrange et les portails, que le jeu montre sous le nom de leur station.
"""
import datetime, json, math, os, re, sys, zipfile
import xml.etree.ElementTree as ET

RACINE, SORTIE, VERSION = sys.argv[1:4]
SYS = os.path.join(RACINE, '5.0-systemes', 'Data', 'ObjectContainers', 'PU', 'system')
REC = os.path.join(RACINE, '5.0-json', 'libs', 'foundry', 'records')


def lire_ini(langue):
    d = {}
    with open(os.path.join(RACINE, '5.0-brut', 'Data', 'Localization', langue, 'global.ini'), encoding='utf-8-sig', errors='replace') as f:
        for ligne in f:
            cle, egal, valeur = ligne.rstrip('\n').partition('=')
            if egal:
                d[cle.split(',')[0].lower()] = valeur.strip()
    return d


EN, FR = lire_ini('english'), lire_ini('french_(france)')


def texte(dico, cle):
    v = dico.get((cle or '').lstrip('@').lower())
    return None if not v or v.startswith('<=') else v.replace('\u2011', '-').replace('\u2092', ' ')


def parcourir(o):
    if isinstance(o, dict):
        yield o
        for v in o.values():
            yield from parcourir(v)
    elif isinstance(o, list):
        for v in o:
            yield from parcourir(v)


def charger(chemin):
    with open(chemin, encoding='utf-8') as f:
        return json.load(f)


# --- DataCore : fiches des lieux, types, services -------------------------------------------------
FICHES = {}
for dossier, _, fichiers in os.walk(os.path.join(REC, 'starmap')):
    for f in fichiers:
        j = charger(os.path.join(dossier, f))
        if j['_RecordName_'].startswith('StarMapObject.'):
            FICHES[j['_RecordId_']] = j
TYPES = {o['_RecordName_'].split('.')[1]: o['name'] for o in parcourir(charger(os.path.join(REC, 'starmap', 'starmapobjecttypes.json'))) if o.get('_Type_') == 'StarMapObjectType' and '_RecordName_' in o}
SERVICES = {o['_RecordName_'].split('.')[1]: o['name'] for o in parcourir(charger(os.path.join(REC, 'starmapamenitytypes', 'starmapamenitytypes.json'))) if o.get('_RecordName_', '').startswith('StarMapAmenityTypeEntry.') and 'name' in o}


# --- Géométrie : positions des enfants composées avec la rotation des parents ---------------------
def qmul(a, b):
    w1, x1, y1, z1 = a
    w2, x2, y2, z2 = b
    return (w1*w2-x1*x2-y1*y2-z1*z2, w1*x2+x1*w2+y1*z2-z1*y2, w1*y2-x1*z2+y1*w2+z1*x2, w1*z2+x1*y2-y1*x2+z1*w2)


def tourner(q, v):
    n = math.sqrt(sum(c*c for c in q))
    q = tuple(c/n for c in q)
    return qmul(qmul(q, (0, *v)), (q[0], -q[1], -q[2], -q[3]))[1:]


def xml_du_socpak(chemin):
    with zipfile.ZipFile(chemin) as z:
        for i in z.infolist():  # les en-têtes locaux gardent des antislashs
            i.orig_filename = i.filename.replace('/', '\\')
        voulu = os.path.basename(chemin)[:-7].lower() + '.xml'
        return ET.fromstring(z.read(next(n for n in z.namelist() if n.lower() == voulu)))


ARCHIVES = {}
for dossier, _, fichiers in os.walk(SYS):
    for f in fichiers:
        chemin = os.path.join(dossier, f)
        ARCHIVES[os.path.relpath(chemin, SYS).replace('\\', '/').lower()] = chemin

NOEUDS = []


def visiter(el, pos, rot, systeme, repere, parent):
    """repere : indice du nœud dont l'archive sert d'origine (planète, point de Lagrange…)."""
    enfants = el.find('ChildObjectContainers')
    if enfants is None:
        return
    for e in enfants.findall('Child'):
        a = e.attrib
        if a.get('class') == 'RastarPlacedElement' or a.get('locationType') == '4':
            continue
        p = tuple(map(float, a.get('pos', '0,0,0').split(',')))
        r = tuple(map(float, a.get('rot', '1,0,0,0').split(',')))
        d = tourner(rot, p)
        ici, ici_rot = tuple(pos[i] + d[i] for i in range(3)), qmul(rot, r)
        k = len(NOEUDS)
        NOEUDS.append({'nom': a.get('entityName', ''), 'fiche': a.get('starMapRecord'), 'niveau': a.get('locationType'), 'classe': a.get('class'), 'pos': ici, 'systeme': systeme, 'repere': repere, 'parent': parent})
        visiter(e, ici, ici_rot, systeme, repere, k)
        archive = a.get('name', '').lower().split('/system/')[-1]
        if archive in ARCHIVES and not archive.endswith('system.socpak'):
            visiter(xml_du_socpak(ARCHIVES[archive]), (0, 0, 0), (1, 0, 0, 0), systeme, k, k)


for s in ('stanton', 'pyro', 'nyx'):
    visiter(xml_du_socpak(os.path.join(SYS, s, s + 'system.socpak')), (0, 0, 0), (1, 0, 0, 0), s, None, None)

# --- Classement -----------------------------------------------------------------------------------
GENRES = [  # premier motif trouvé dans le nom interne
    ('abri', r'em_?shelter'), ('centre', r'^s\d_dc_'), ('planque', r'stash|jumptown'), ('depot', r'depot_otlw'),
    ('village', r'drlct_st'), ('course', r'racing_static'), ('base_asteroide', r'ab_mine|asteroid|ab_pyro'),
    ('colonie', r'_col_'), ('securite', r'security|hdrso|_sp_|mtsc'), ('bunker', r'ugf|fob_abnd'),
    ('installation', r'orbtl|orbital|orbi|datalab|stmgn|borehole'),
]


def genre(n, v, nom):
    t = TYPES.get((v.get('type') or {}).get('_RecordId_'), '')
    if t in ('Star', 'Planet', 'Moon'):
        return {'Star': 'etoile', 'Planet': 'planete', 'Moon': 'lune'}[t]
    if t == 'LandingZone' or nom == 'Levski':
        return 'ville'
    if t == 'JumpPoint':
        return 'portail'
    if t == 'LagrangePoint':
        return 'lagrange'
    if 'Comm Array' in nom:
        return 'antenne'
    if t.startswith('Asteroid') and nom.startswith('Cluster'):
        return 'amas'
    for g, motif in GENRES:
        if re.search(motif, n['nom'], re.I) or (g == 'base_asteroide' and re.match(r'(RAB|RMB|PYAM)-', nom)):
            return g
    if t.startswith('Manmade'):
        return 'station'
    return 'avant_poste'


# Fautes de frappe des textes anglais du jeu, corrigées pour que les filtres se regroupent.
FAUTES = {'Tarantite': 'Taranite', 'Alumium': 'Aluminum'}
RESSOURCES = {'vaisseau': 'Potential Ship Mineables', 'main': 'Potential Hand Mineables', 'cueillette': 'Potential Harvestables'}


def ressources(desc):
    out = {}
    for cle, titre in RESSOURCES.items():
        m = re.search(re.escape(titre) + r':\s*(.*?)(?=\n\s*Potential |\Z)', desc, re.S)
        if m:
            out[cle] = [FAUTES.get(x.strip(), x.strip()) for x in m.group(1).split('\n') if x.strip()]
    return out


def cle(nom, pris):
    base = re.sub(r'[^a-z0-9]+', '-', nom.lower()).strip('-')
    k, i = base, 2
    while k in pris:
        k, i = f'{base}-{i}', i + 1
    pris.add(k)
    return k


def arrondi(p):
    return [round(c / 1000, 3) for c in p]  # km


astres, lieux, pris, id_de = [], [], set(), {}


def rattachement(n):
    """Astre ou point de Lagrange qui porte le lieu ; None = position dans le repère du système."""
    r = n['repere']
    return id_de.get(r)


for i, n in enumerate(NOEUDS):
    f = FICHES.get(n['fiche'])
    if not f:
        continue
    v = f['_RecordValue_']
    nom = texte(EN, v['name'])
    if not nom or nom == 'RSI Event Platform':
        continue
    g = genre(n, v, nom)
    if v['hideInStarmap'] and g not in ('lagrange', 'portail'):
        continue
    desc_en, desc_fr = texte(EN, v['description']) or '', texte(FR, v['description']) or ''
    desc_en, desc_fr = desc_en.replace('\\n', '\n'), desc_fr.replace('\\n', '\n')
    e = {'id': cle(f"{n['systeme']}-{nom}", pris), 'nom': nom, 'genre': g, 'systeme': n['systeme'], 'fiche': f['_RecordName_'][14:]}
    # Clé du nom dans global.ini, quand elle diffère de la fiche : l'app relit ce nom dans la langue installée.
    cle_nom = (v['name'] or '').lstrip('@')
    if cle_nom.lower() != e['fiche'].lower():
        e['cle_nom'] = cle_nom
    nom_fr = texte(FR, v['name'])
    if nom_fr and nom_fr != nom:
        e['nom_fr'] = nom_fr
    p = n['repere']
    rattache = id_de.get(p)
    if p is not None and rattache is None:  # repère sans fiche : on remonte sa position dans le système
        n['pos'] = tuple(NOEUDS[p]['pos'][k] + n['pos'][k] for k in range(3))
    e['pos_km'] = arrondi(n['pos'])
    if g in ('etoile', 'planete', 'lune'):
        e['rayon_km'] = round(v['size'] / 1000, 3)
        pere = id_de.get(n['parent'])
        if pere and g != 'etoile' and 'star' not in NOEUDS[n['parent']]['nom'].lower() and NOEUDS[n['parent']]['nom'] != 'OOC_Stanton':
            e['autour_de'] = pere
    elif rattache:
        e['repere'] = rattache
        if g in ('lagrange', 'portail'):  # amas et épaves autour d'un point : pas des points eux-mêmes
            e['genre'] = g = 'amas'
    else:  # station en orbite : position dans le système, mais on garde l'astre voisin
        pere = NOEUDS[n['parent']] if n['parent'] is not None else None
        if pere and id_de.get(n['parent']) and 'star' not in pere['nom'].lower() and pere['nom'] != 'OOC_Stanton':
            e['autour_de'] = id_de[n['parent']]
    propre = re.split(r'\n\s*(?=Potential )', desc_en)[0].strip()
    if propre:
        e['description'] = propre
    if desc_fr:
        e['description_fr'] = desc_fr.strip()
    res = ressources(desc_en)
    if res:
        e['ressources'] = res
    serv = [SERVICES[a['_RecordId_']] for a in v['amenities'] if a.get('_RecordId_') in SERVICES]
    if serv:
        e['services'] = serv
    id_de[i] = e['id']
    (astres if 'rayon_km' in e else lieux).append(e)

# Nyx I : lieux posés par le générateur du jeu ; le nom lisible est entre parenthèses.
for i, n in enumerate(NOEUDS):
    if n['systeme'] != 'nyx' or n['niveau'] not in ('1', '2', '3') or 'easteregg' in n['nom'] or not id_de.get(n['repere']):
        continue
    m = re.search(r'\(([^)]+)\)', n['nom'])
    hub = n['niveau'] == '3' and re.search(r'_xl_', n['nom'])
    if not m or (n['niveau'] == '3' and not hub):
        continue
    g = {'1': 'region', '2': 'groupe', '3': 'hub'}[n['niveau']]
    e = {'id': cle(f'nyx-{m.group(1)}', pris), 'nom': m.group(1), 'genre': g, 'systeme': 'nyx', 'repere': id_de[n['repere']], 'pos_km': arrondi(n['pos'])}
    theme = re.search(r'_ht_a_([a-z]+)', n['nom'])
    if theme and g != 'region' and theme.group(1) != 'xs':
        e['activite'] = theme.group(1)
    lieux.append(e)

sortie = {
    'version_jeu': VERSION, 'lu_le': datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'),
    'source': 'datacore-local', 'confiance': 'haute',
    'unites': 'pos_km : km, dans le repère du système, ou de l\'astre nommé par « repere »',
    'astres': astres, 'lieux': lieux,
}
with open(SORTIE, 'w', encoding='utf-8') as f:
    json.dump(sortie, f, ensure_ascii=False, separators=(',', ':'))
from collections import Counter
print(len(astres), 'astres', len(lieux), 'lieux', Counter((l['systeme'], l['genre']) for l in lieux))
