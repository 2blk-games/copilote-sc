"""Extrait du DataCore (JSON produit par StarBreaker) la température de référence de chaque planète et
lune, et ce que supporte un corps sans protection.
Usage : python -I extraire_climats.py <dossier 5.0-json> <sortie.json> <version_jeu>

Ce que ces températures sont : la valeur unique que la fiche d'atmosphère de l'astre donne au jeu. Ce
qu'elles ne sont pas : la température à un endroit donné. Le jeu la fait varier avec la nuit, l'altitude
et le vent, sans que la règle soit dans les fiches. D'où la confiance « faible » du paquet."""
import datetime, json, os, re, sys

JSON_DIR, SORTIE, VERSION = sys.argv[1:4]
REC = os.path.join(JSON_DIR, 'libs', 'foundry', 'records')
ATMO = os.path.join(REC, 'roomsystem', 'atmospherestatetemplates', 'system')
CORPS = os.path.join(REC, 'actorenvironmentcomponent', 'actorenvironment.json')

# Géantes gazeuses : pas de sol où marcher, et la fiche vaut pour l'intérieur des nuages (les plateformes
# d'Orison sont tempérées). On ne les garde pas.
GEANTES = {'Stanton2', 'Pyro5'}

def charger(chemin):
    with open(chemin, encoding='utf-8') as f:
        return json.load(f)

def rel(chemin):
    return os.path.relpath(chemin, JSON_DIR).replace('\\', '/')

astres = {}
for dossier, _, fichiers in sorted(os.walk(ATMO)):
    for f in sorted(fichiers):
        # « stanton2b.json » : un astre. Les autres fiches sont des salles (prison, tunnel).
        if not re.fullmatch(r'(stanton|pyro|nyx)\d[a-z]?\.json', f):
            continue
        chemin = os.path.join(dossier, f)
        d = charger(chemin)
        etat = d['_RecordValue_']['state']
        if etat.get('temperatureMod') != 'Override':
            continue
        code = d['_RecordName_'].split('.')[-1]
        if code in GEANTES:
            continue
        astres[code] = {'reference_c': round(etat['temperature'] - 273.15, 2), 'source': rel(chemin)}

t = charger(CORPS)['_RecordValue_']['temperatureParams']
paquet = {
    'meta': {
        'version_jeu': VERSION,
        'lu_le': datetime.date.today().isoformat(),
        'confiance': 'faible',
        'source': "DataCore du jeu (Data.p4k), extrait par StarBreaker ; script atelier/climats/extraire_climats.py",
        'notes': [
            "reference_c : température unique de la fiche d'atmosphère de l'astre. Ni nuit, ni altitude, ni vent : "
            "la température lue sur place s'en écarte de plusieurs dizaines de degrés. À présenter comme une estimation.",
            "corps_nu : plage que supporte un corps sans protection.",
        ],
    },
    'corps_nu': {
        'temperature_min_c': t['bodyDefaultMinTemperatureThreshold'],
        'temperature_max_c': t['bodyDefaultMaxTemperatureThreshold'],
        'source': rel(CORPS),
    },
    'astres': dict(sorted(astres.items(), key=lambda x: x[0].lower())),
}
with open(SORTIE, 'w', encoding='utf-8', newline='\n') as f:
    json.dump(paquet, f, ensure_ascii=False, indent=1)
    f.write('\n')
print(len(astres), 'astres')
