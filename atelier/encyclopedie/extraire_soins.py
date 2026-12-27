"""Extrait du DataCore 5.0 (JSON produit par StarBreaker) les injecteurs médicaux (stylos CureLife) :
substance, taux de drogue dans le sang ajouté (BDL), points de vie rendus, effets posés, et les seuils du BDL du joueur.
Usage : python -I extraire_soins.py <dossier 5.0-json> <dossier 5.0-brut> <sortie.json> <version_jeu>
Les effets sont gardés sous leur nom de fichier (« HurtLocomotionMask »…) : c'est l'app qui les met en mots."""
import glob, json, os, sys, datetime

JSON_DIR, BRUT_DIR, SORTIE, VERSION = sys.argv[1:5]
REC = os.path.join(JSON_DIR, 'libs', 'foundry', 'records')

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
    def propre(s):
        if not s:
            return None
        # La description commence par « Manufacturer: … \n Item Type: … » : on garde le dernier paragraphe.
        return s.split('\\n\\n')[-1].replace('\\n', ' ').strip()
    return propre(en), propre(fr)

def charger(chemin):
    with open(chemin, encoding='utf-8') as f:
        return json.load(f)

def rel(chemin):
    return os.path.relpath(chemin, JSON_DIR).replace('\\', '/')

# --- Substances (consumabletypes.json) ---
BASE = os.path.join(REC, 'consumabletypesdatabase', 'consumabletypes.json')
substances = {}
def parcourir(o):
    if isinstance(o, dict):
        if o.get('_Type_') == 'ConsumableSubtype' and 'typeName' in o:
            substances[o['_RecordId_']] = o
        for v in o.values():
            parcourir(v)
    elif isinstance(o, list):
        for v in o:
            parcourir(v)
parcourir(charger(BASE))

# --- Injecteurs ---
injecteurs = []
DOSSIER = os.path.join(REC, 'entities', 'scitem', 'consumables')
for chemin in sorted(glob.glob(os.path.join(DOSSIER, 'crlf_consumable_*.json'))):
    ident = os.path.basename(chemin)[:-5]
    if '_ea_' in ident:
        continue  # stylo d'Arena Commander / Squadron 42, pas dans l'univers persistant
    fiche = charger(chemin)
    fiche = fiche.get('_RecordValue_', fiche)
    comp = {c.get('_Type_'): c for c in fiche.get('Components', []) if isinstance(c, dict)}
    conso, achat = comp.get('SCItemConsumableParams'), comp.get('SCItemPurchasableParams')
    if not conso or not achat:
        continue
    # Le nom vient de la clé « item_Name<fichier> » : le champ displayName de plusieurs fiches pointe encore sur l'AdrenaPen.
    cle = next((c for c in (ident, ident.replace('steroid_', 'steroids_')) if ('item_name' + c) in LOC_EN), None)
    if not cle:
        continue
    nom_en, nom_fr = texte('item_Name' + cle)
    if not nom_en:
        continue
    desc_en, desc_fr = texte('item_Desc' + cle)
    volume = (conso.get('consumableVolume') or {}).get('microSCU') or 0
    bdl = soin = faim = soif = 0.0
    repit_radiation_s = None
    effets, noms_substances = [], []
    for contenu in conso.get('defaultContents', []):
        s = substances.get((contenu.get('consumableSubtype') or {}).get('_RecordId_'))
        if not s:
            continue
        dose = volume * (contenu.get('ratio') or 0)
        en, _ = texte(s.get('consumableName'))
        if en:
            noms_substances.append(en)
        for e in s.get('effectsPerMicroSCU', []):
            t = e.get('_Type_')
            if t == 'ConsumableEffectHealth':
                soin += (e.get('healthChange') or 0) * dose
            elif t == 'ConsumableEffectModifyActorStatus':
                points = (e.get('statPointChange') or 0) * dose
                if e.get('statType') == 'BloodDrugLevel':
                    bdl += points
                elif e.get('statType') == 'Hunger':
                    faim += points
                elif e.get('statType') == 'Thirst':
                    soif += points
                elif e.get('statType') == 'BodyRadiation' and e.get('statCooldownChange'):
                    repit_radiation_s = e['statCooldownChange']
            elif t == 'ConsumableEffectAddBuffEffect':
                effet = {'type': e.get('buffType')}
                duree = (e.get('buffDurationOverride') or {}).get('durationOverride')
                if duree:
                    effet['duree_s'] = duree
                effets.append(effet)
            elif t == 'ConsumableEffectGas':
                effets.append({'type': 'Oxygene'})
    injecteurs.append({
        'id': ident, 'nom': nom_en, 'nom_fr': nom_fr, 'description': desc_en, 'description_fr': desc_fr,
        'substances': noms_substances, 'volume_uscu': volume,
        'bdl': round(bdl, 2), 'soin': round(soin, 2), 'faim': round(faim, 2), 'soif': round(soif, 2),
        'repit_radiation_s': repit_radiation_s, 'effets': effets, 'fiche': rel(chemin),
    })

# --- Seuils du taux de drogue dans le sang (joueur de l'univers persistant) ---
STATUT = os.path.join(REC, 'actorstatuscomponent', 'playerstatuspu.json')
bdl_joueur = None
for stat in charger(STATUT)['_RecordValue_'].get('actorStats', []):
    if stat.get('statType') != 'BloodDrugLevel':
        continue
    surdose = None
    for lie in stat.get('linkedStats', []):
        if lie.get('linkedStat') == 'OverdoseLevel':
            surdose = ((lie.get('linkedStatSetup') or {}).get('ruleForPassingValue') or {}).get('threshold')
    paliers = []
    for st in (stat.get('effectSetup') or {}).get('actorStatuses', []):
        d = st.get('statusTrigger') or {}
        paliers.append({'type': st.get('actorStatusType'), 'de': d.get('triggerMinThreshold'), 'a': d.get('triggerMaxThreshold'),
                        'effets': sorted({x.get('statusEffectType') for x in st.get('statusEffectTriggers', []) if x.get('statusEffectType')})})
    bdl_joueur = {'maximum': stat.get('maximumStatValue'), 'baisse_par_s': stat.get('decayRate'), 'surdose': surdose,
                  'paliers': paliers, 'fiche': rel(STATUT)}

sortie = {
    'meta': {
        'version_jeu': VERSION, 'lu_le': datetime.date.today().isoformat(),
        'source': 'DataCore (consumabletypesdatabase, entities/scitem/consumables, actorstatuscomponent/playerstatuspu), JSON StarBreaker',
        'confiance': 'moyenne',
        'limites': "Valeurs des fiches, pas mesurées en jeu. Les effets sont des noms de fichier, mis en mots par l'app.",
    },
    'bdl': bdl_joueur,
    'injecteurs': injecteurs,
}
with open(SORTIE, 'w', encoding='utf-8') as f:
    json.dump(sortie, f, ensure_ascii=False, indent=1)
print(len(injecteurs), 'injecteurs ;', 'BDL', json.dumps(bdl_joueur, ensure_ascii=False)[:300])
