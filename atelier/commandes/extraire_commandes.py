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
    cartes, actions = [], []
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
                continue  # sans libellé = action interne, non réglable dans le menu du jeu
            def touche(k):
                v = (b.get(k) or '').strip()
                return v or None
            actions.append({
                'carte': a['name'], 'id': b['name'],
                'nom_fr': lib(b.get('UILabel'), fr), 'nom_en': en_lib,
                'aide_en': lib(b.get('UIDescription'), en),
                'clavier': touche('keyboard'), 'souris': touche('mouse'),
            })
    paquet = {
        'version_jeu': version,
        'source': 'datacore-local',
        'lu_le': datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'),
        'confiance': 'haute',
        'remarque': 'Data/Libs/Config/defaultProfile.xml et global.ini du jeu du joueur, lus avec StarBreaker.',
        'cartes': cartes, 'actions': actions,
    }
    with open(sortie, 'w', encoding='utf-8') as f:
        json.dump(paquet, f, ensure_ascii=False, indent=1)
    print(len(cartes), 'cartes,', len(actions), 'actions,', sum(1 for a in actions if a['nom_fr']), 'avec libellé FR')


if __name__ == '__main__':
    main(*sys.argv[1:5])
