"""Extrait du DataCore 5.0 (JSON produit par StarBreaker) l'équipement de combat des vaisseaux :
armes, missiles, boucliers, et pour chaque vaisseau jouable son équipement par défaut.
Usage : python -I extraire_equipement.py <dossier 5.0-json> <dossier 5.0-brut> <sortie.json> <version_jeu>
Chaque fiche garde son fichier d'origine (champ « source »). Aucun prix : ils ne sont pas dans le jeu."""
import json, os, sys, datetime

JSON_DIR, BRUT_DIR, SORTIE, VERSION = sys.argv[1:5]
REC = os.path.join(JSON_DIR, 'libs', 'foundry', 'records')
SHIPS = os.path.join(REC, 'entities', 'scitem', 'ships')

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
    """Texte anglais et français d'une clé « @... » ; None si le jeu n'a pas de vrai texte."""
    if not cle or not cle.startswith('@'):
        return None, None
    k = cle[1:].lower()
    en, fr = LOC_EN.get(k), LOC_FR.get(k)
    if en and ('PLACEHOLDER' in en or en.startswith('<=') or en.startswith('@')):
        en = None
    return (en.strip() if en else None), (fr.strip() if fr else None)

def charger(chemin):
    with open(chemin, encoding='utf-8') as f:
        return json.load(f)

def rel(chemin):
    return os.path.relpath(chemin, JSON_DIR).replace('\\', '/')

def composants(d):
    return [c for c in ((d.get('_RecordValue_') or {}).get('Components') or []) if isinstance(c, dict)]

def composant(d, type_):
    for c in composants(d):
        if c.get('_Type_') == type_:
            return c
    return None

def attachdef(d):
    return (composant(d, 'SAttachableComponentParams') or {}).get('AttachDef') or {}

def classe(d):
    return d['_RecordName_'].split('.', 1)[1]

def fabricant(chemin_ref):
    """Code du fabricant d'après le chemin de sa fiche (…scitemmanufacturer.behr.json → BEHR)."""
    if not isinstance(chemin_ref, str) or 'scitemmanufacturer.' not in chemin_ref:
        return None
    return chemin_ref.rsplit('scitemmanufacturer.', 1)[1].replace('.json', '').upper()

def fabricant_du_nom(c):
    """À défaut de fiche fabricant : le code de quatre lettres qui ouvre ou suit le genre dans le nom de classe."""
    for bout in c.split('_')[:3]:
        if len(bout) == 4 and bout.isalpha() and bout.upper() not in ('SHLD', 'POWR', 'COOL', 'QDRV', 'RADR', 'MISL'):
            return bout.upper()
    return None

def ref_vers_chemin(ref):
    """« file://./../../libs/foundry/records/x/y.json » → chemin absolu dans l'extraction."""
    if isinstance(ref, dict):
        ref = ref.get('_RecordPath_')
    if not isinstance(ref, str) or 'libs/foundry/records/' not in ref:
        return None
    p = ref.split('libs/foundry/records/', 1)[1]
    if not p.endswith('.json'):
        p += '.json'
    return os.path.join(REC, *p.split('/'))

INTERDITS = ('template', 'test', 'lowpoly', 'fake', 'dummy', 'placeholder')

def interdit(nom_fichier):
    n = nom_fichier.lower()
    return any(x in n for x in INTERDITS)

GENRES_DEGATS = {'DamagePhysical': 'physique', 'DamageEnergy': 'energie', 'DamageDistortion': 'distorsion',
                 'DamageThermal': 'thermique', 'DamageBiochemical': 'biochimique', 'DamageStun': 'etourdissement'}

def degats(info):
    # Sous un millième, c'est une valeur de remplissage du jeu (9e-05 sur les armes à distorsion), pas un dégât.
    return {fr: round(info[k], 3) for k, fr in GENRES_DEGATS.items() if isinstance(info, dict) and (info.get(k) or 0) >= 0.001}

def fiche_base(d, f):
    ad = attachdef(d)
    r = {'id': classe(d), 'taille': ad.get('Size'), 'grade': ad.get('Grade'),
         'fabricant': fabricant(ad.get('Manufacturer')) or fabricant_du_nom(classe(d)), 'source': rel(f)}
    r['nom'], r['nom_fr'] = nom((ad.get('Localization') or {}).get('Name'))
    return r

# --- Index de toutes les fiches d'objets de vaisseau, par nom de classe en minuscules ---
INDEX = {}
for racine, _, fichiers in os.walk(os.path.join(REC, 'entities', 'scitem')):
    for f in fichiers:
        if f.endswith('.json'):
            INDEX.setdefault(f[:-5].lower(), os.path.join(racine, f))

# --- Armes ---
def tir_simple(action, ammo):
    """Dégâts d'un tir et vitesse d'après l'action de tir et la munition."""
    lp = action.get('launchParams') or {}
    plombs = lp.get('pelletCount') or 1
    mult = lp.get('damageMultiplier') or 1.0
    pp = (ammo or {}).get('projectileParams') or {}
    par_plomb = degats(pp.get('damage'))
    # Les armes à distorsion portent leurs dégâts dans l'explosion du projectile, pas dans son impact.
    for k, v in degats(((pp.get('detonationParams') or {}).get('explosionParams') or {}).get('damage')).items():
        par_plomb[k] = round(par_plomb.get(k, 0) + v, 3)
    return {k: round(v * plombs * mult, 3) for k, v in par_plomb.items()}, plombs

def propre_a_un_vaisseau(fichier, etiquettes, exigees=''):
    """Arme dessinée pour un vaisseau ou une tourelle précise : le jeu ne la laisse pas monter ailleurs.
    Le champ « RequiredTags » de la fiche le dit quand il est rempli (ex. VNCL_Scythe_Base) ; sinon on le lit
    dans le nom du fichier et dans les étiquettes de la fiche."""
    if exigees.strip():
        return True
    n = fichier.lower()
    if any(x in n for x in ('bespoke', '_turret', 'idris', 'bengal', 'javelin')):
        return True
    reste = [t for t in etiquettes.split() if t not in ('flightReady', 'weaponMountUsable')]
    return not reste or any('_' in t or '$' in t or t in ('VanguardNose', 'PDC') for t in reste)

def lire_arme(f):
    d = charger(f)
    ad = attachdef(d)
    if ad.get('Type') != 'WeaponGun':
        return None
    r = fiche_base(d, f)
    if not r['nom']:
        return None
    if propre_a_un_vaisseau(os.path.basename(f), ad.get('Tags') or '', ad.get('RequiredTags') or ''):
        r['propre'] = True
    arme = composant(d, 'SCItemWeaponComponentParams') or {}
    cont = composant(d, 'SAmmoContainerComponentParams') or {}
    chemin_ammo = ref_vers_chemin(cont.get('ammoParamsRecord'))
    ammo = charger(chemin_ammo)['_RecordValue_'] if chemin_ammo and os.path.exists(chemin_ammo) else None
    if ammo:
        r['vitesse_m_s'] = ammo.get('speed')
        r['duree_vie_s'] = ammo.get('lifetime')
    if cont.get('maxAmmoCount'):
        r['munitions'] = cont.get('maxAmmoCount')
    actions = arme.get('fireActions') or []
    if not actions:
        return None
    fa = actions[0]
    t = fa.get('_Type_')
    if t in ('SWeaponActionFireSingleParams', 'SWeaponActionFireRapidParams'):
        r['mode'] = 'coup' if t.endswith('SingleParams') else 'rafale'
        r['degats_tir'], r['plombs'] = tir_simple(fa, ammo)
        r['cadence_tr_min'] = fa.get('fireRate')
    elif t == 'SWeaponActionSequenceParams':
        entrees = [e for e in fa.get('sequenceEntries') or [] if e.get('weaponAction')]
        if not entrees:
            return None
        wa = entrees[0]['weaponAction']
        duree, tirs = 0.0, 0
        for e in entrees:
            rep = e.get('repetitions') or 1
            delai = e.get('delay') or 0
            if not delai:
                return None
            duree += rep * (60.0 / delai if e.get('unit') == 'RPM' else delai)
            tirs += rep
        r['mode'] = 'coup'
        if wa.get('_Type_') == 'SWeaponActionFireBurstParams':
            # Rafale de plusieurs tirs par déclenchement : cadence non reconstituée avec certitude.
            r['mode'] = 'salve'
            r['salve'] = wa.get('shotCount')
            r['degats_tir'], r['plombs'] = tir_simple({}, ammo)
        else:
            r['degats_tir'], r['plombs'] = tir_simple(wa, ammo)
            r['cadence_tr_min'] = round(tirs / duree * 60.0, 2) if duree else None
    elif t == 'SWeaponActionFireChargedParams':
        wa = fa.get('weaponAction') or {}
        r['mode'] = 'charge'
        r['degats_tir'], r['plombs'] = tir_simple(wa, ammo)
        mult = (fa.get('maxChargeModifier') or {}).get('damageMultiplier') or 1.0
        r['degats_tir'] = {k: round(v * mult, 3) for k, v in r['degats_tir'].items()}
        r['charge_s'] = fa.get('chargeTime')
        r['repos_s'] = fa.get('cooldownTime')
    elif t == 'SWeaponActionFireBeamParams':
        r['mode'] = 'faisceau'
        r['degats_s'] = degats(fa.get('damagePerSecond'))
        r['portee_pleine_m'] = fa.get('fullDamageRange')
        r['portee_nulle_m'] = fa.get('zeroDamageRange')
        if not r['degats_s']:
            return None
    else:
        return None
    if r['mode'] != 'faisceau' and not r.get('degats_tir'):
        return None
    if r.get('plombs') == 1:
        r.pop('plombs')
    return r

armes = {}
for f in sorted(os.listdir(os.path.join(SHIPS, 'weapons'))):
    chemin = os.path.join(SHIPS, 'weapons', f)
    if not f.endswith('.json') or interdit(f):
        continue
    a = lire_arme(chemin)
    if a:
        armes[a['id'].lower()] = a

# --- Missiles ---
missiles = {}
for racine, _, fichiers in os.walk(os.path.join(SHIPS, 'weapons', 'missiles')):
    for f in sorted(fichiers):
        if not f.endswith('.json') or interdit(f):
            continue
        chemin = os.path.join(racine, f)
        d = charger(chemin)
        if attachdef(d).get('Type') != 'Missile':
            continue
        mp = composant(d, 'SCItemMissileParams') or {}
        r = fiche_base(d, chemin)
        r['degats'] = degats((mp.get('explosionParams') or {}).get('damage'))
        r['vitesse_m_s'] = (mp.get('GCSParams') or {}).get('linearSpeed')
        r['duree_vie_s'] = mp.get('maxLifetime')
        if r['nom'] and r['degats']:
            missiles[r['id'].lower()] = r

# --- Boucliers ---
boucliers = {}
for f in sorted(os.listdir(os.path.join(SHIPS, 'shieldgenerator'))):
    chemin = os.path.join(SHIPS, 'shieldgenerator', f)
    if not f.endswith('.json') or interdit(f):
        continue
    d = charger(chemin)
    sp = composant(d, 'SCItemShieldGeneratorParams')
    if not sp:
        continue
    r = fiche_base(d, chemin)
    r['points'] = sp.get('MaxShieldHealth')
    r['regen_s'] = sp.get('MaxShieldRegen')
    r['delai_touche_s'] = sp.get('DamagedRegenDelay')
    r['delai_tombe_s'] = sp.get('DownedRegenDelay')
    if r['nom'] and r['points']:
        boucliers[r['id'].lower()] = r

# --- Vaisseaux et équipement par défaut ---
EXCLUS_VAISSEAU = ('_pu_', '_ai_', '_ea_', '_display', '_unmanned', '_tutorial', '_s42', '_nointerior', '_test',
                   '_derelict', '_wreck', '_mission', '_template', '_npc', '_gamemaster', '_indestructible',
                   '_cinematic', '_static', '_teach', 'eaobjective', 'orbital_sentry', 'probe_', '_dunlevy')

# --- Moteurs quantiques ---
quantiques = {}
dossier_q = os.path.join(SHIPS, 'quantumdrive')
for f in sorted(os.listdir(dossier_q)) if os.path.isdir(dossier_q) else []:
    chemin = os.path.join(dossier_q, f)
    if not f.endswith('.json') or interdit(f):
        continue
    d = charger(chemin)
    qp = composant(d, 'SCItemQuantumDriveParams')
    if not qp or attachdef(d).get('Type') != 'QuantumDrive':
        continue
    p = qp.get('params') or {}
    r = fiche_base(d, chemin)
    r.update({'vitesse_m_s': p.get('driveSpeed'), 'acceleration_1_m_s2': p.get('stageOneAccelRate'),
              'acceleration_2_m_s2': p.get('stageTwoAccelRate'), 'mise_en_route_s': p.get('spoolUpTime'),
              'repos_s': p.get('cooldownTime'), 'carburant_scu_par_gm': qp.get('quantumFuelRequirement')})
    # L'unité de « quantumFuelRequirement » n'est pas écrite dans la fiche : la lecture admise par les outils de la
    # communauté est « millième de SCU par mégamètre », soit des SCU par gigamètre. À confirmer en jeu.
    if r['nom'] and r['vitesse_m_s'] and r['carburant_scu_par_gm']:
        quantiques[r['id'].lower()] = r

def capacite_reservoir(d):
    """Capacité d'un réservoir, en SCU (ResourceContainer.capacity)."""
    c = (composant(d, 'ResourceContainer') or {}).get('capacity') or {}
    return c.get('standardCargoUnits') or (c.get('centiSCU') or 0) / 100 or (c.get('microSCU') or 0) / 1e6

def capacite_soute(d):
    """SCU d'une grille de soute : ses dimensions intérieures comptées en caisses de 1,25 m de côté."""
    chemin = ref_vers_chemin((composant(d, 'SCItemInventoryContainerComponentParams') or {}).get('containerParams'))
    if not chemin or not os.path.exists(chemin):
        return 0
    dim = (charger(chemin).get('_RecordValue_') or {}).get('interiorDimensions') or {}
    n = 1
    for axe in ('x', 'y', 'z'):
        n *= int(((dim.get(axe) or 0) + 1e-6) // 1.25)
    return n

def lire_vol(d):
    """Vitesses du contrôleur de vol (IFCSParams)."""
    i = composant(d, 'IFCSParams') or {}
    # Les vitesses de rotation de speedProfile sont les mêmes sur presque tous les vaisseaux (60, 60, 200) :
    # ce ne sont pas celles que l'on sent en jeu, on ne les garde pas.
    r = {'scm_m_s': i.get('scmSpeed'), 'boost_avant_m_s': i.get('boostSpeedForward'), 'boost_arriere_m_s': i.get('boostSpeedBackward'),
         'max_m_s': i.get('maxSpeed')}
    return {k: v for k, v in r.items() if v}

def lire_blindage(d):
    """Points du blindage et part des dégâts qu'il laisse passer (SCItemVehicleArmorParams)."""
    a = composant(d, 'SCItemVehicleArmorParams') or {}
    m = a.get('damageMultiplier') or {}
    r = {'points': (composant(d, 'SHealthComponentParams') or {}).get('Health'),
         'degats_recus': {fr: m.get(k) for k, fr in GENRES_DEGATS.items() if m.get(k) is not None and fr in ('physique', 'energie', 'distorsion')}}
    return r if r['points'] else None

AUTRES = {'PowerPlant': 'generateurs', 'Cooler': 'refroidisseurs', 'QuantumDrive': 'quantum', 'Radar': 'radars'}
composants_vus = {}

def tailles_port(parent, nom_port):
    """Tailles acceptées par un emplacement d'un objet (monture, tourelle)."""
    pc = composant(parent, 'SItemPortContainerComponentParams') if parent else None
    for p in (pc or {}).get('Ports') or []:
        if isinstance(p, dict) and (p.get('Name') or '').lower() == (nom_port or '').lower():
            return p.get('MinSize'), p.get('MaxSize')
    return None, None

def parcourir(chargement, v, parent=None, poste='pilote', port_racine=None):
    for e in (chargement or {}).get('entries') or []:
        ref = e.get('entityClassReference')
        chemin = ref_vers_chemin(ref) or INDEX.get((e.get('entityClassName') or '').lower())
        if not chemin or not os.path.exists(chemin):
            continue
        d = charger(chemin)
        ad = attachdef(d)
        t = ad.get('Type')
        port = e.get('itemPortName')
        racine = port_racine or port
        ici = poste
        if t == 'TurretBase' or (t == 'Turret' and ad.get('SubType') not in ('GunTurret',)):
            ici = 'tourelle'
        elif t == 'Turret' and parent is None and 'remote' in os.path.basename(chemin):
            ici = 'tourelle'
        cid = classe(d).lower()
        if t == 'WeaponGun' and cid in armes:
            mini, maxi = tailles_port(parent, port)
            ligne = {'port': racine, 'arme': armes[cid]['id'], 'poste': ici}
            if maxi:
                ligne['taille_min'], ligne['taille_max'] = mini, maxi
            if parent is not None and attachdef(parent).get('Type') == 'Turret' and attachdef(parent).get('SubType') == 'GunTurret':
                ligne['monture'] = classe(parent)
            v['armes'].append(ligne)
        elif t == 'Missile' and cid in missiles:
            v['missiles'][missiles[cid]['id']] = v['missiles'].get(missiles[cid]['id'], 0) + 1
        elif t == 'Shield' and cid in boucliers:
            v['boucliers'].append(boucliers[cid]['id'])
        elif t == 'QuantumFuelTank':
            v['reservoir_quantique_scu'] = round(v.get('reservoir_quantique_scu', 0) + capacite_reservoir(d), 4)
        elif t == 'FuelTank':
            v['hydrogene_scu'] = round(v.get('hydrogene_scu', 0) + capacite_reservoir(d), 4)
        elif t == 'CargoGrid':
            v['soute_scu'] = v.get('soute_scu', 0) + capacite_soute(d)
        elif t == 'FlightController' and 'vol' not in v:
            vol = lire_vol(d)
            if vol:
                v['vol'] = vol
        elif t == 'Armor' and 'blindage' not in v:
            b = lire_blindage(d)
            if b:
                v['blindage'] = b
        elif t in AUTRES and not interdit(os.path.basename(chemin)):
            fb = fiche_base(d, chemin)
            if fb['nom']:
                fb['genre'] = AUTRES[t]
                composants_vus[cid] = fb
                v[AUTRES[t]].append(fb['id'])
        parcourir(e.get('loadout'), v, d, ici, racine)

vaisseaux = []
base = os.path.join(REC, 'entities', 'spaceships')
for f in sorted(os.listdir(base)):
    if not f.endswith('.json') or any(x in f.lower() for x in EXCLUS_VAISSEAU) or interdit(f):
        continue
    chemin = os.path.join(base, f)
    d = charger(chemin)
    vc = composant(d, 'VehicleComponentParams')
    if not vc:
        continue
    n_en, n_fr = nom(vc.get('vehicleName'))
    if not n_en:
        continue
    v = {'id': classe(d), 'nom': n_en, 'nom_fr': n_fr, 'fabricant': fabricant(vc.get('manufacturer')),
         'equipage': vc.get('crewSize'), 'role': nom(vc.get('vehicleRole'))[0], 'source': rel(chemin),
         'armes': [], 'missiles': {}, 'boucliers': [], 'generateurs': [], 'refroidisseurs': [], 'quantum': [], 'radars': []}
    boite = vc.get('maxBoundingBoxSize') or {}
    if boite.get('y'):
        # Boîte qui contient le vaisseau. L'ordre des axes change d'une fiche à l'autre : du plus grand au plus petit.
        v['dimensions_m'] = sorted([boite.get('x') or 0, boite.get('y') or 0, boite.get('z') or 0], reverse=True)
    parcourir((composant(d, 'SEntityComponentDefaultLoadoutParams') or {}).get('loadout'), v)
    vaisseaux.append(v)

# Un même nom affiché peut couvrir plusieurs fiches (variantes internes) : on garde la plus courte.
par_nom = {}
for v in vaisseaux:
    garde = par_nom.get(v['nom'])
    if garde is None or len(v['id']) < len(garde['id']):
        par_nom[v['nom']] = v
vaisseaux = sorted(par_nom.values(), key=lambda v: v['nom'])

sortie = {
    'version_jeu': VERSION,
    'lu_le': datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'),
    'source': 'datacore-local',
    'confiance': 'haute',
    'note': "Valeurs de base des fiches du jeu. Les prix ne sont pas dans les fichiers. "
            "Les bonus de puissance, la surchauffe et le condensateur du vaisseau ne sont pas comptés.",
    'armes': sorted(armes.values(), key=lambda a: (a['taille'] or 0, a['nom'])),
    'missiles': sorted(missiles.values(), key=lambda a: (a['taille'] or 0, a['nom'])),
    'boucliers': sorted(boucliers.values(), key=lambda a: (a['taille'] or 0, a['nom'])),
    'quantiques': sorted(quantiques.values(), key=lambda a: (a['taille'] or 0, a['nom'])),
    'composants': sorted(composants_vus.values(), key=lambda a: (a['genre'], a['taille'] or 0, a['nom'])),
    'vaisseaux': vaisseaux,
}
with open(SORTIE, 'w', encoding='utf-8') as f:
    json.dump(sortie, f, ensure_ascii=False, separators=(',', ':'))
print(len(quantiques), 'moteurs quantiques,', len(armes), 'armes,', len(missiles), 'missiles,', len(boucliers), 'boucliers,',
      len(composants_vus), 'composants,', len(vaisseaux), 'vaisseaux')
