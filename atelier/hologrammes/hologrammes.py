"""Hologrammes des vaisseaux, tirés du jeu du joueur, sur son PC (jamais dans le dépôt ni l'installeur).

  python hologrammes.py lister  <5.0-json> <global.ini anglais> <dossier sortie> <version>
  python hologrammes.py generer <starbreaker.exe> <Data.p4k> <dossier sortie> [classe ...]
  python hologrammes.py pilote  <starbreaker.exe> <Data.p4k> <dossier sortie> [loadout.xml]

`lister` écrit <sortie>/index.json : classe d'entité et nom anglais de chaque vaisseau pilotable.
`generer` exporte en .glb (StarBreaker, sans intérieur ni matériaux) les classes données,
ou toutes celles de l'index qui manquent, et note le fichier dans l'index.
`pilote` exporte la silhouette en armure, debout (pose de l'écran de sélection), sous
<sortie>/pilote.glb : premier nom que l'app essaie pour l'écran À pied.
Le Copilote lit seulement ce dossier. Les modèles de `generer` sont nus (sans couleurs) : l'app les montre,
puis les refait elle-même en vraies couleurs à la montée à bord (ADR 0029).
"""
import datetime, json, os, re, subprocess, sys, time

EXCLUS = ('pu_ai', '_ai_', 'unmanned', 'collector', '_display', 'template', '_test', 'wreck', 'derelict',
          'tutorial', '_nointerior', 'fleetweek', '_hangar', '_showdown', '_boarding', 'drone', '_dummy', '_s42')


def lire_ini(chemin):
    d = {}
    with open(chemin, encoding='utf-8-sig', errors='replace') as f:
        for l in f:
            if '=' in l:
                k, v = l.rstrip('\n').split('=', 1)
                d[k.split(',')[0].lower()] = v.strip()
    return d


def lister(json_dir, ini, sortie, version):
    noms = lire_ini(ini)
    base = os.path.join(json_dir, 'libs', 'foundry', 'records', 'entities')
    index = {}
    for sous in ('spaceships', 'groundvehicles'):
        for racine, _, fichiers in os.walk(os.path.join(base, sous)):
            for f in fichiers:
                bas = f.lower()
                if not bas.endswith('.json') or any(x in bas for x in EXCLUS):
                    continue
                t = open(os.path.join(racine, f), encoding='utf-8', errors='replace').read()
                cle = re.search(r'"vehicleName"\s*:\s*"@([^"]+)"', t)
                nom = noms.get(cle.group(1).lower()) if cle else None
                if not nom or 'placeholder' in nom.lower():
                    continue
                classe = f[:-5]
                index[classe] = {'nom': nom, 'genre': 'sol' if sous == 'groundvehicles' else 'espace'}
    os.makedirs(sortie, exist_ok=True)
    chemin = os.path.join(sortie, 'index.json')
    ancien = json.load(open(chemin, encoding='utf-8')) if os.path.exists(chemin) else {}
    for c, v in index.items():
        if c in ancien.get('vaisseaux', {}):
            v.update({k: x for k, x in ancien['vaisseaux'][c].items() if k in ('fichier', 'genere_le')})
    paquet = {'version_jeu': version, 'source': 'datacore-local', 'confiance': 'haute',
              'lu_le': datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'),
              'vaisseaux': dict(sorted(index.items()))}
    json.dump(paquet, open(chemin, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print(len(index), 'vaisseaux listés')


def generer(starbreaker, p4k, sortie, classes):
    chemin = os.path.join(sortie, 'index.json')
    paquet = json.load(open(chemin, encoding='utf-8'))
    v = paquet['vaisseaux']
    cibles = classes or [c for c in v if not v[c].get('fichier')]
    for i, c in enumerate(cibles, 1):
        fichier = c.lower() + '.glb'
        cible = os.path.join(sortie, fichier)
        t0 = time.time()
        r = subprocess.run([starbreaker, 'entity', 'export', c, cible, '--p4k', p4k, '--materials', 'none',
                            '--lod', '2', '--no-interior', '--no-lights'], capture_output=True, text=True)
        ok = r.returncode == 0 and os.path.exists(cible)
        print(f'[{i}/{len(cibles)}] {c} {"ok" if ok else "ÉCHEC"} {time.time() - t0:.1f} s', flush=True)
        if ok:
            v.setdefault(c, {'nom': c})
            v[c]['fichier'] = fichier
            v[c]['genere_le'] = datetime.date.today().isoformat()
            json.dump(paquet, open(chemin, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
        else:
            print((r.stderr or r.stdout)[-400:])


ARMURE = r'Data\Scripts\Loadouts\Character\Human\Armor\NPC\UEE\marine_Armor_Heavy.xml'
POSE = r'Data\Animations\Characters\Human\male_v7\character_select_screen.dba'


def pilote(starbreaker, p4k, sortie, loadout=ARMURE):
    cible = os.path.join(sortie, 'pilote.glb')
    r = subprocess.run([starbreaker, 'armour', 'export', cible, '--p4k', p4k, '--loadout', loadout,
                        '--body-anim', POSE, '--body-anim-clip', 'char_customizer_stand_idle_01'],
                       capture_output=True, text=True)
    print('pilote.glb', 'ok' if r.returncode == 0 and os.path.exists(cible) else 'ÉCHEC ' + (r.stderr or r.stdout)[-400:])


if __name__ == '__main__':
    if sys.argv[1] == 'lister':
        lister(*sys.argv[2:6])
    elif sys.argv[1] == 'pilote':
        pilote(*sys.argv[2:6])
    else:
        generer(sys.argv[2], sys.argv[3], sys.argv[4], sys.argv[5:])
