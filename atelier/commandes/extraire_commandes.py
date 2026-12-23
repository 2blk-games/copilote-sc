"""Extrait la liste des commandes du jeu (cartes, actions, libellés FR/EN, touches par défaut).

Usage : python extraire_commandes.py <defaultProfile.xml> <dossier Localization> <sortie.json> <version>
defaultProfile.xml vient de Data.p4k (Data/Libs/Config/defaultProfile.xml, format CryXmlB),
tiré avec StarBreaker sur le PC du joueur ; les libellés viennent des global.ini du jeu.
"""
import json, sys, os, datetime
sys.path.insert(0, os.path.dirname(__file__))
from cryxml import lire


def lire_ini(chemin):
    t = {}
    if not os.path.exists(chemin):
        return t
    with open(chemin, encoding='utf-8-sig', errors='replace') as f:
        for ligne in f:
            if '=' in ligne:
                k, v = ligne.rstrip('\n').split('=', 1)
                t[k.split(',')[0].strip().lower()] = v.strip()
    return t


def main(profil, loc, sortie, version):
    fr = lire_ini(os.path.join(loc, 'french_(france)', 'global.ini'))
    en = lire_ini(os.path.join(loc, 'english', 'global.ini'))

    def lib(cle, table):
        if not cle or not cle.startswith('@'):
            return None
        return table.get(cle[1:].lower()) or None

    noeuds = lire(profil)
    cartes, actions, internes = [], [], []
    # Façons d'appuyer définies par le jeu (appui bref, maintien, double appui…).
    activations = {x['attrs']['name']: {'multi': int(x['attrs'].get('multiTap', 1)), 'delai_s': max(0.0, float(x['attrs'].get('pressTriggerThreshold', -1)))}
                   for x in noeuds if x['tag'] == 'ActivationMode' and 'name' in x['attrs']}
    # Axes de joystick inversés d'origine : le jeu ne les écrit pas dans actionmaps.xml.
    def inverses(i):
        n = noeuds[i]
        ici = [n['attrs']['name']] if n['tag'] == 'optiongroup' and n['attrs'].get('invert') == '1' else []
        return ici + [x for e in n['enfants'] for x in inverses(e)]
    axes = [x for i, n in enumerate(noeuds) if n['tag'] == 'optiontree' and n['attrs'].get('type') == 'joystick' for x in inverses(i)]
    lu_le = datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
    for c in noeuds:
        if c['tag'] != 'actionmap':
            continue
        a = c['attrs']
        cat_en = lib(a.get('UICategory'), en) or lib(a.get('UILabel'), en)
        cartes.append({'id': a['name'], 'nom_fr': lib(a.get('UILabel'), fr), 'nom_en': lib(a.get('UILabel'), en), 'categorie_en': cat_en})
        for i in c['enfants']:
            x = noeuds[i]
            if x['tag'] != 'action':
                continue
            b = x['attrs']
            en_lib = lib(b.get('UILabel'), en)
            if not en_lib:
                internes.append([a['name'], b['name']])  # sans libellé = action interne, non réglable dans le menu du jeu
                continue
            def touche(k):
                v = (b.get(k) or '').strip()
                return v or None
            actions.append({
                'carte': a['name'], 'id': b['name'],
                'nom_fr': lib(b.get('UILabel'), fr), 'nom_en': en_lib,
                'aide_en': lib(b.get('UIDescription'), en),
                'clavier': touche('keyboard'), 'souris': touche('mouse'), 'joystick': touche('joystick'),
                'activation': b.get('activationMode') or b.get('ActivationMode') or b.get('activationmode'),
            })
    paquet = {
        'version_jeu': version,
        'source': 'datacore-local',
        'lu_le': lu_le,
        'confiance': 'haute',
        'remarque': 'Data/Libs/Config/defaultProfile.xml et global.ini du jeu du joueur, lus avec StarBreaker.',
        'activations': activations, 'cartes': cartes, 'actions': actions, 'internes': internes,
        'inversions_origine': {'source': 'datacore-local', 'lu_le': lu_le, 'version_jeu': version, 'confiance': 'haute', 'axes': axes},
    }
    # Constaté en jeu, pas lisible dans les fichiers : repris du paquet précédent, à revérifier à chaque patch.
    if os.path.exists(sortie):
        with open(sortie, encoding='utf-8') as f:
            ancien = json.load(f)
        if 'cartes_effacees' in ancien:
            paquet['cartes_effacees'] = ancien['cartes_effacees']
    with open(sortie, 'w', encoding='utf-8') as f:
        json.dump(paquet, f, ensure_ascii=False, indent=1)
    print(len(cartes), 'cartes,', len(actions), 'actions,', sum(1 for a in actions if a['nom_fr']), 'avec libellé FR')


if __name__ == '__main__':
    main(*sys.argv[1:5])
