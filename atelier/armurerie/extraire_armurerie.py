"""Extrait du DataCore 5.0 (JSON produit par StarBreaker) l'équipement à pied :
armes de poing et d'épaule (dégâts, cadence, chargeur, perte de dégâts avec la distance)
et pièces d'armure (protection, températures supportées, radiations, rangement).
Usage : python -I extraire_armurerie.py <dossier 5.0-json> <dossier 5.0-brut> <sortie.json> <version_jeu>
Chaque fiche garde son fichier d'origine (champ « source »). Aucun prix : ils ne sont pas dans le jeu."""
import json, os, re, sys, datetime

JSON_DIR, BRUT_DIR, SORTIE, VERSION = sys.argv[1:5]
REC = os.path.join(JSON_DIR, 'libs', 'foundry', 'records')
SCITEM = os.path.join(REC, 'entities', 'scitem')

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
    if en and en.startswith('PH - '):
        en = None
    if fr and ('TRANSLATION NOT FOUND' in fr or 'PLACEHOLDER' in fr):
        fr = None
    return (en.strip() if en else None), (fr.strip() if fr else None)

def charger(chemin):
    with open(chemin, encoding='utf-8') as f:
        return json.load(f)

def rel(chemin):
    return os.path.relpath(chemin, JSON_DIR).replace('\\', '/')

def composant(d, type_):
    for c in ((d.get('_RecordValue_') or {}).get('Components') or []):
        if isinstance(c, dict) and c.get('_Type_') == type_:
            return c
    return None

def attachdef(d):
    return (composant(d, 'SAttachableComponentParams') or {}).get('AttachDef') or {}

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

GENRES_DEGATS = {'DamagePhysical': 'physique', 'DamageEnergy': 'energie', 'DamageDistortion': 'distorsion',
                 'DamageThermal': 'thermique', 'DamageBiochemical': 'biochimique', 'DamageStun': 'etourdissement'}

def degats(info):
    # Sous un millième, c'est une valeur de remplissage du jeu, pas un dégât.
    return {fr: round(info[k], 3) for k, fr in GENRES_DEGATS.items() if isinstance(info, dict) and (info.get(k) or 0) >= 0.001}

# --- Armes à pied ---
# Le genre se lit dans le nom de classe (behr_rifle_ballistic_01) : le jeu n'a pas de champ plus précis que Small/Medium/Large.
GENRES_ARME = {'pistol': 'pistolet', 'smg': 'pistolet-mitrailleur', 'rifle': 'fusil', 'lmg': 'mitrailleuse', 'hmg': 'mitrailleuse lourde',
               'sniper': 'fusil de précision', 'shotgun': 'fusil à pompe', 'glauncher': 'lance-grenades', 'special': 'arme lourde'}
BASE_ARME = re.compile(r'^([a-z0-9]+)_(' + '|'.join(GENRES_ARME) + r')_(ballistic|energy)_(\d\d)$')

def degats_munition(ammo, plombs=1, mult=1.0):
    pp = (ammo or {}).get('projectileParams') or {}
    par_plomb = degats(pp.get('damage'))
    for k, v in degats(((pp.get('detonationParams') or {}).get('explosionParams') or {}).get('damage')).items():
        par_plomb[k] = round(par_plomb.get(k, 0) + v, 3)
    return {k: round(v * plombs * mult, 3) for k, v in par_plomb.items()}

def lire_mode(fa, ammo):
    """Un mode de tir lisible, ou None si l'action n'est pas un tir que l'on sait chiffrer."""
    t = (fa or {}).get('_Type_')
    if t in ('SWeaponActionFireSingleParams', 'SWeaponActionFireRapidParams', 'SWeaponActionFireBurstParams'):
        lp = fa.get('launchParams') or {}
        if (lp.get('projectileType') or 'Primary') != 'Primary':
            # Tir d'une seconde munition (lance-grenades sous le canon…) : pas chiffré ici.
            return None
        plombs = lp.get('pelletCount') or 1
        m = {'mode': {'SWeaponActionFireSingleParams': 'coup', 'SWeaponActionFireRapidParams': 'rafale'}.get(t, 'salve'),
             'cadence_tr_min': fa.get('fireRate'), 'degats_tir': degats_munition(ammo, plombs, lp.get('damageMultiplier') or 1.0)}
        if plombs > 1:
            m['plombs'] = plombs
        if (lp.get('ammoCost') or 1) != 1:
            m['munitions_par_tir'] = lp.get('ammoCost')
        if t.endswith('BurstParams'):
            m['salve'] = fa.get('shotCount')
            m['repos_s'] = fa.get('cooldownTime')
        return m if m['degats_tir'] and m['cadence_tr_min'] else None
    if t == 'SWeaponActionFireChargedParams':
        m = lire_mode(fa.get('weaponAction'), ammo)
        if not m:
            return None
        mult = (fa.get('maxChargeModifier') or {}).get('damageMultiplier') or 1.0
        m['mode'] = 'charge'
        m['charge_s'] = fa.get('chargeTime')
        m['degats_tir_charge'] = {k: round(v * mult, 3) for k, v in m['degats_tir'].items()}
        return m
    if t == 'SWeaponActionFireBeamParams':
        ds = degats(fa.get('damagePerSecond'))
        return {'mode': 'faisceau', 'degats_s': ds, 'portee_pleine_m': fa.get('fullDamageRange'),
                'portee_nulle_m': fa.get('zeroDamageRange')} if ds else None
    if t == 'SWeaponActionDynamicConditionParams':
        # Arme qui change de tir selon sa chaleur : on garde le tir de départ.
        return lire_mode(fa.get('defaultWeaponAction'), ammo)
    if t == 'SWeaponActionSequenceParams':
        entrees = [e for e in fa.get('sequenceEntries') or [] if e.get('weaponAction')]
        duree, tirs = 0.0, 0
        for e in entrees:
            rep, delai = e.get('repetitions') or 1, e.get('delay') or 0
            if not delai:
                return None
            duree += rep * (60.0 / delai if e.get('unit') == 'RPM' else delai)
            tirs += rep
        m = lire_mode(entrees[0]['weaponAction'], ammo) if entrees else None
        if m and duree:
            m['cadence_tr_min'] = round(tirs / duree * 60.0, 2)
        return m
    return None

armes, variantes_armes = {}, {}
DOSSIER_ARMES = os.path.join(SCITEM, 'weapons', 'fps_weapons')
for f in sorted(os.listdir(DOSSIER_ARMES)):
    m = re.match(r'^([a-z0-9]+_[a-z]+_[a-z]+_\d\d)', f)
    if m and f.endswith('.json'):
        variantes_armes[m.group(1)] = variantes_armes.get(m.group(1), 0) + 1
for f in sorted(os.listdir(DOSSIER_ARMES)):
    b = BASE_ARME.match(f[:-5]) if f.endswith('.json') else None
    if not b:
        continue
    chemin = os.path.join(DOSSIER_ARMES, f)
    d = charger(chemin)
    ad = attachdef(d)
    if ad.get('Type') != 'WeaponPersonal':
        continue
    en, fr = nom((ad.get('Localization') or {}).get('Name'))
    if not en:
        continue
    arme = composant(d, 'SCItemWeaponComponentParams') or {}
    chemin_chargeur = ref_vers_chemin(arme.get('ammoContainerRecord'))
    cont, ammo = {}, None
    if chemin_chargeur and os.path.exists(chemin_chargeur):
        cont = composant(charger(chemin_chargeur), 'SAmmoContainerComponentParams') or {}
        chemin_ammo = ref_vers_chemin(cont.get('ammoParamsRecord'))
        if chemin_ammo and os.path.exists(chemin_ammo):
            ammo = charger(chemin_ammo)['_RecordValue_']
    modes = [x for x in (lire_mode(fa, ammo) for fa in arme.get('fireActions') or []) if x]
    if not modes:
        continue
    r = {'id': f[:-5], 'nom': en, 'nom_fr': fr, 'fabricant': b.group(1).upper(), 'genre': GENRES_ARME[b.group(2)],
         'famille': 'balistique' if b.group(3) == 'ballistic' else 'energie',
         'gabarit': {'Small': 'poing', 'Medium': 'epaule', 'Large': 'lourde'}.get(ad.get('SubType')),
         'taille': ad.get('Size'), 'modes': modes, 'source': rel(chemin)}
    masse = ((composant(d, 'SEntityPhysicsControllerParams') or {}).get('PhysType') or {}).get('Mass')
    if masse:
        r['masse_kg'] = masse
    if cont.get('maxAmmoCount'):
        r['chargeur'] = cont.get('maxAmmoCount')
    if ammo:
        r['vitesse_m_s'] = ammo.get('speed')
        r['duree_vie_s'] = ammo.get('lifetime')
        chute = ((ammo.get('projectileParams') or {}).get('damageDropParams') or {})
        # La perte de dégâts est donnée par genre de dégât : on garde celle du genre principal de l'arme.
        principal = max(modes[0].get('degats_tir') or modes[0].get('degats_s') or {'': 0}, key=lambda k: (modes[0].get('degats_tir') or modes[0].get('degats_s') or {'': 0})[k])
        cle = next((k for k, v in GENRES_DEGATS.items() if v == principal), None)
        if cle and (chute.get('damageDropPerMeter') or {}).get(cle):
            r['chute'] = {'debut_m': (chute.get('damageDropMinDistance') or {}).get(cle) or 0,
                          'par_m': chute['damageDropPerMeter'][cle],
                          'plancher': (chute.get('damageDropMinDamage') or {}).get(cle) or 0}
    if variantes_armes.get(f[:-5], 1) > 1:
        r['variantes'] = variantes_armes[f[:-5]] - 1
    armes[r['id']] = r

# --- Protections : une fiche du jeu par classe d'armure ---
protections = {}
def protection(ref):
    chemin = ref_vers_chemin(ref)
    if not chemin or not os.path.exists(chemin):
        return None
    cle = os.path.basename(chemin)[:-5]
    if cle not in protections:
        v = charger(chemin)['_RecordValue_']
        dr = v.get('damageResistance') or {}
        protections[cle] = {'source': rel(chemin), 'degats_recus': {
            fr: (dr.get(k) or {}).get('Multiplier') for k, fr in (
                ('PhysicalResistance', 'physique'), ('EnergyResistance', 'energie'), ('DistortionResistance', 'distorsion'),
                ('ThermalResistance', 'thermique'), ('BiochemicalResistance', 'biochimique'), ('StunResistance', 'etourdissement'))}}
    return cle

# --- Pièces d'armure ---
PIECES = {'Char_Armor_Torso': 'torse', 'Char_Armor_Arms': 'bras', 'Char_Armor_Legs': 'jambes', 'Char_Armor_Helmet': 'casque',
          'Char_Armor_Backpack': 'sac', 'Char_Armor_Undersuit': 'combinaison'}
CLASSES = {'Light': 'legere', 'Medium': 'moyenne', 'Heavy': 'lourde'}
ECARTES = ('test', 'invisible', 'mannequin', 'ai_exclusive', 'template', 'dummy', '_npc', 'skelext')
RACINES = [os.path.join(SCITEM, 'characters', 'human', 'armor', 'pu_armor'), os.path.join(SCITEM, 'characters', 'human', 'starwear', 'helmet')]
COULEUR = re.compile(r'^(.*?_\d\d)(?:_.*)?$')

groupes = {}
for racine in RACINES:
    for dossier, _, fichiers in os.walk(racine):
        for f in sorted(fichiers):
            if not f.endswith('.json') or any(x in f.lower() for x in ECARTES):
                continue
            m = COULEUR.match(f[:-5])
            groupes.setdefault(m.group(1) if m else f[:-5], []).append(os.path.join(dossier, f))

def mots_communs(noms):
    """Le début commun des noms des variantes, mot à mot : « Novikov Core Blue », « Novikov Core Red » → « Novikov Core »."""
    listes = [n.split() for n in noms]
    commun = []
    for groupe in zip(*listes):
        if len(set(groupe)) != 1:
            break
        commun.append(groupe[0])
    return ' '.join(commun) or noms[0]

armures = {}
for base, chemins in sorted(groupes.items()):
    fiches = []
    for chemin in chemins:
        d = charger(chemin)
        ad = attachdef(d)
        en, fr = nom((ad.get('Localization') or {}).get('Name'))
        if ad.get('Type') in PIECES and en:
            fiches.append((chemin, d, ad, en, fr))
    if not fiches:
        continue
    chemin, d, ad, en, fr = fiches[0]
    vet = composant(d, 'SCItemClothingParams') or {}
    arm = composant(d, 'SCItemSuitArmorParams') or {}
    temp = vet.get('TemperatureResistance') or {}
    rad = vet.get('RadiationResistance') or {}
    r = {'id': base, 'nom': mots_communs([x[3] for x in fiches]), 'piece': PIECES[ad['Type']],
         'classe': CLASSES.get(ad.get('SubType')), 'source': rel(chemin)}
    frs = [x[4] for x in fiches if x[4]]
    if frs:
        r['nom_fr'] = mots_communs(frs)
    if len(fiches) > 1:
        r['variantes'] = len(fiches) - 1
    if temp.get('MinResistance') or temp.get('MaxResistance'):
        r['temperature_min_c'], r['temperature_max_c'] = temp.get('MinResistance'), temp.get('MaxResistance')
    if rad.get('MaximumRadiationCapacity'):
        r['radiation_capacite'] = rad.get('MaximumRadiationCapacity')
        r['radiation_dissipation_s'] = rad.get('RadiationDissipationRate')
    p = protection(arm.get('damageResistance'))
    if p:
        r['protection'] = p
    ch_inv = ref_vers_chemin((composant(d, 'SCItemInventoryContainerComponentParams') or {}).get('containerParams'))
    if ch_inv and os.path.exists(ch_inv):
        cap = (((charger(ch_inv)['_RecordValue_'].get('inventoryType') or {}).get('capacity') or {}).get('microSCU'))
        if cap:
            r['rangement_uscu'] = cap
    armures[base] = r

sortie = {
    'meta': {'version_jeu': VERSION, 'lu_le': datetime.date.today().isoformat(), 'confiance': 'haute',
             'source': 'DataCore du jeu (Data.p4k), extrait par StarBreaker ; script atelier/armurerie/extraire_armurerie.py',
             'notes': ['Valeurs de base des fiches : ni accessoires, ni usure.',
                       'Protection : part des dégâts encore reçue, par classe d\'armure (1 = aucun effet).']},
    'armes': armes, 'protections': protections, 'armures': armures,
}
with open(SORTIE, 'w', encoding='utf-8') as f:
    json.dump(sortie, f, ensure_ascii=False, separators=(',', ':'))
print(len(armes), 'armes ;', len(armures), 'pièces d\'armure ;', len(protections), 'protections')
