import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import paquetBrut from '../../../donnees/patchs/5.0.0/commandes.json';
import {
  analyser, ecrire, chargerLibellesApp, chercher, nomAction, nomCarte, clePartie, croiser, diagnostiquer, entreeDansMode, fabriquerProfil, faconDe, lireCommandes, lireEntree, lireGremlin, modifier, monter, nomSource,
  CONTEXTES, SOLR2, type PaquetCommandes,
  ajouterModifications, modeAffiche, nommerProfils, MODE_DIRECT, type Modification,
} from '../src/index';

const paquet = paquetBrut as unknown as PaquetCommandes;
const fixture = (nom: string) => readFileSync(new URL(`./fixtures/${nom}`, import.meta.url), 'utf8');
const gremlin = lireGremlin(fixture('gremlin.xml'));
const jeu = lireCommandes(fixture('actionmaps.xml'));
const reference = lireCommandes(fixture('profil.xml'));

describe('xml', () => {
  it('lit attributs, texte, entités, commentaires et marque d\'ordre d\'octets', () => {
    const n = analyser('\ufeff<?xml version="1.0"?><!-- c --><a x="1 &amp; 2"><b>t &lt; u</b><c/></a>');
    expect(n.attrs.x).toBe('1 & 2');
    expect(n.enfants.map((e) => e.nom)).toEqual(['b', 'c']);
    expect(n.enfants[0].texte).toBe('t < u');
  });
  it('refuse un document mal formé', () => {
    expect(() => analyser('<a><b></a>')).toThrow();
    expect(() => analyser('<a>')).toThrow();
    expect(() => analyser('')).toThrow();
  });
  it('réécrit ce qu\'il a lu', () => {
    const n = analyser('<a x="&quot;"><b/><c y="1">z</c></a>');
    expect(analyser(ecrire(n))).toEqual(n);
  });
});

describe('profil Joystick Gremlin', () => {
  it('lit les sticks, les couches et ce que chaque bouton envoie', () => {
    expect(gremlin.modes).toEqual([{ nom: 'SCM Mode', parent: null }, { nom: 'Modifier', parent: 'SCM Mode' }]);
    const b1 = entreeDansMode(gremlin, 'G', 'bouton', 1, 'SCM Mode')!;
    expect(b1.vjoy).toEqual([{ vjoy: 1, genre: 'bouton', numero: 1, appui: 'direct' }]);
    expect(entreeDansMode(gremlin, 'G', 'bouton', 1, 'Modifier')!.vjoy[0].numero).toBe(51);
  });
  it('distingue appui court et appui long, et suit les macros', () => {
    const b19 = entreeDansMode(gremlin, 'G', 'bouton', 19, 'SCM Mode')!;
    expect(b19.vjoy).toEqual([
      { vjoy: 1, genre: 'bouton', numero: 19, appui: 'court' },
      { vjoy: 1, genre: 'bouton', numero: 95, appui: 'long', macro: true },
    ]);
    expect(b19.note).toBe('Tap for lights & hold for night vision.');
  });
  it('une couche hérite de sa couche parente', () => {
    expect(entreeDansMode(gremlin, 'G', 'bouton', 19, 'Modifier')!.mode).toBe('SCM Mode');
    expect(entreeDansMode(gremlin, 'G', 'bouton', 7, 'Modifier')).toBeNull();
  });
  it('voit les changements de couche, la souris et les axes lus comme des boutons', () => {
    expect(entreeDansMode(gremlin, 'G', 'bouton', 28, 'SCM Mode')!.modes).toEqual([{ cible: 'Modifier', temporaire: true, appui: 'direct' }]);
    expect(entreeDansMode(gremlin, 'D', 'axe', 4, 'SCM Mode')!.souris).toBe(true);
    expect(entreeDansMode(gremlin, 'G', 'axe', 4, 'Modifier')!.vjoy[0]).toMatchObject({ numero: 45, butee: -1 });
  });
  it('« Use Heuristic », le réglage par défaut, démarre sur le premier mode', () => {
    const p = lireGremlin(fixture('gremlin.xml').replace('<startup-mode>SCM Mode<', '<startup-mode>Use Heuristic<'));
    expect(p.demarrage).toBe('SCM Mode');
    const m = monter(p);
    expect(modeAffiche(m, MODE_DIRECT, p.demarrage)).toBe('SCM Mode');
    expect(modeAffiche(m, 'Modifier', p.demarrage)).toBe('Modifier');
    expect(modeAffiche(m, MODE_DIRECT, 'Use Heuristic')).toBe('SCM Mode');
    expect(modeAffiche({ ...m, modes: [] }, 'x', null)).toBe(MODE_DIRECT);
  });
  it('refuse un fichier qui n\'est pas un profil', () => {
    expect(() => lireGremlin('<ActionMaps/>')).toThrow();
  });
});

describe('fichiers de commandes du jeu', () => {
  it('lit actionmaps.xml : liaisons, façon d\'appuyer, sticks', () => {
    expect(jeu.format).toBe('actionmaps');
    expect(jeu.liaisons).toContainEqual({ carte: 'spaceship_movement', action: 'v_toggle_landing_system', entree: 'js1_button1', multiTap: 2 });
    expect(jeu.liaisons).toContainEqual({ carte: 'spaceship_movement', action: 'v_roll_left', entree: 'js2_' });
    expect(jeu.sticks.filter((s) => s.produit).map((s) => s.instance)).toEqual([1, 2]);
  });
  it('lit un profil exporté et ses inversions d\'axes', () => {
    expect(reference.format).toBe('profil');
    expect(reference.nom).toBe('REFERENCE');
    expect(reference.sticks[0].inversions).toEqual({ mgv_move: true });
  });
  it('lier déplace l\'action sans toucher à son réglage clavier', () => {
    const l = modifier(jeu.liaisons, [{ type: 'lier', carte: 'seat_general', action: 'v_enter_remote_turret_1', entree: 'js2_button5' }]);
    expect(l.filter((x) => x.action === 'v_enter_remote_turret_1').map((x) => x.entree)).toEqual(['kb1_up', 'js2_button5']);
    expect(l).toHaveLength(jeu.liaisons.length);
  });
  it('retirer vide la ligne, oublier la supprime', () => {
    const l = modifier(jeu.liaisons, [{ type: 'retirer', carte: 'lights_controller', action: 'v_lights' }, { type: 'oublier', carte: 'spaceship_movement', action: 'v_action_du_patch_d_avant' }]);
    expect(l.find((x) => x.action === 'v_lights')!.entree).toBe('js1_');
    expect(l.some((x) => x.action === 'v_action_du_patch_d_avant')).toBe(false);
  });
  it('garde une modification par action et par périphérique, la dernière', () => {
    const a = { carte: 'seat_general', action: 'v_eject' };
    const clavier: Modification = { type: 'lier', ...a, entree: 'kb1_up' };
    const stick: Modification = { type: 'lier', ...a, entree: 'js2_button5' };
    expect(ajouterModifications([clavier], [stick])).toEqual([clavier, stick]);
    expect(ajouterModifications([clavier, stick], [{ type: 'lier', ...a, entree: 'js1_button9' }])).toEqual([clavier, { type: 'lier', ...a, entree: 'js1_button9' }]);
    // « Retirer » sans périphérique vise le joystick, comme dans `modifier`.
    expect(ajouterModifications([clavier, stick], [{ type: 'retirer', ...a }])).toEqual([clavier, { type: 'retirer', ...a }]);
    expect(ajouterModifications([clavier, stick], [{ type: 'oublier', ...a }])).toEqual([{ type: 'oublier', ...a }]);
    expect(ajouterModifications([{ type: 'oublier', ...a }], [stick])).toEqual([stick]);
    expect(ajouterModifications([], [stick, { ...stick, entree: 'js1_button1' }])).toHaveLength(1);
    expect(ajouterModifications([stick], [{ ...stick, carte: 'autre' }])).toHaveLength(2);
  });
  it('donne un nom unique à chaque profil : le plus récent gagne, le fichier nomme les anonymes', () => {
    const profil = (nom: string | null) => ({ ...reference, nom });
    const r = nommerProfils([
      { fichier: 'layout_b', profil: { ...profil('X'), sticks: [] } }, { fichier: 'layout_a', profil: profil('X') },
      { fichier: 'layout_c', profil: profil(null) }, { fichier: 'layout_d', profil: profil('') },
    ]);
    expect(r.map((p) => p.nom)).toEqual(['X', 'layout_c', 'layout_d']);
    expect(r[0].sticks).toEqual([]);
  });
  it('fabrique un profil que le jeu sait charger, sans changer le fichier de départ', () => {
    const avant = JSON.stringify(jeu.liaisons);
    const xml = fabriquerProfil(jeu, [{ type: 'lier', carte: 'spaceship_quantum', action: 'v_toggle_qdrive_engagement', entree: 'js2_button7', multiTap: 2 }], 'essai_1', reference);
    expect(JSON.stringify(jeu.liaisons)).toBe(avant);
    const p = lireCommandes(xml);
    expect(p.format).toBe('profil');
    expect(p.nom).toBe('essai_1');
    expect(p.liaisons).toContainEqual({ carte: 'spaceship_quantum', action: 'v_toggle_qdrive_engagement', entree: 'js2_button7', multiTap: 2 });
    expect(p.liaisons).toHaveLength(jeu.liaisons.length + 1);
    // En-tête d'un export du jeu : périphériques branchés seulement, catégories reprises du modèle.
    expect(xml).toContain('<joystick instance="2"/>');
    expect(xml).not.toContain('instance="3"');
    expect(xml).toContain('@ui_CCSpaceFlight');
    // Une commande retirée garde l'espace que le jeu écrit.
    expect(xml).toContain('<rebind input="js2_ "/>');
    expect(xml).toContain('deadzone="0.05"');
  });
  it('refuse un nom de profil qui sortirait du dossier', () => {
    expect(() => fabriquerProfil(jeu, [], '../x')).toThrow();
    expect(() => fabriquerProfil(jeu, [], '')).toThrow();
  });
});

describe('croisement bouton physique et action du jeu', () => {
  const montage = monter(gremlin);
  const t = croiser(montage, jeu.liaisons, paquet);
  const sur = (cote: 'G' | 'D', c: string, p: string, mode = 'SCM Mode') => (t.parPartie.get(clePartie(cote, c, p, mode)) ?? []).map((a) => `${a.liaison.action}:${a.facon}:${a.appui}`);

  it('pose chaque action sur sa commande, avec sa façon d\'appuyer', () => {
    expect(sur('G', 'inter1', 'haut').sort()).toEqual(['v_autoland:maintien:direct', 'v_retract_landing_system:appui:direct', 'v_toggle_landing_system:double:direct']);
    expect(sur('D', 'manche', 'x')).toEqual(['v_yaw:appui:direct']);
  });
  it('suit la couche Modificateur et les appuis longs de Joystick Gremlin', () => {
    expect(sur('G', 'inter1', 'haut', 'Modifier')).toEqual(['v_action_du_patch_d_avant:appui:direct']);
    expect(sur('G', 'bouton19', 'appui')).toEqual(['v_light_amplification_toggle:bref:long', 'v_lights:appui:court']);
  });
  it('met de côté ce qu\'aucun bouton n\'envoie et ce qui n\'est pas un joystick', () => {
    expect(t.orphelines.map((l) => l.action)).toEqual(['v_vtol_toggle', 'v_enter_remote_turret_1']);
    expect(t.autres.map((l) => l.entree)).toEqual(['kb1_up']);
  });
  it('sans Joystick Gremlin, les sticks parlent directement au jeu', () => {
    const direct = monter(null);
    expect(direct.modes).toHaveLength(1);
    expect(direct.sources.get('js1_button1')![0]).toMatchObject({ cote: 'G', controle: 'inter1', partie: 'haut' });
    expect(direct.sources.get('js2_rotz')![0]).toMatchObject({ cote: 'D', controle: 'manche', partie: 'torsion' });
  });
  it('un bouton qui envoie deux fois la même entrée ne pose l\'action qu\'une fois', () => {
    const avec = (...vjoy: { appui: 'direct' | 'court' | 'long'; macro?: boolean }[]) => {
      const m = monter({ ...gremlin, entrees: gremlin.entrees.map((e) => (e.cote === 'G' && e.numero === 1 && e.genre === 'bouton' && e.mode === 'SCM Mode'
        ? { ...e, vjoy: vjoy.map((v) => ({ vjoy: 1, genre: 'bouton' as const, numero: 1, ...v })) } : e)) });
      const k = clePartie('G', 'inter1', 'haut', 'SCM Mode');
      return { em: m.emissions.get(k), n: croiser(m, jeu.liaisons, paquet).parPartie.get(k)!.filter((a) => a.liaison.action === 'v_autoland').length };
    };
    expect(avec({ appui: 'direct', macro: true }, { appui: 'direct', macro: true })).toEqual({ em: [{ entree: 'js1_button1', appui: 'direct', macro: true }], n: 1 });
    expect(avec({ appui: 'court' }, { appui: 'long' })).toEqual({ em: [{ entree: 'js1_button1', appui: 'direct' }], n: 1 });
  });
  it('nomme une commande en clair', () => {
    expect(nomSource({ cote: 'G', controle: 'inter1', partie: 'haut' })).toBe('Stick gauche · Interrupteur 1 vers le haut');
    expect(nomSource({ cote: 'D', controle: 'bouton35', partie: 'appui' })).toBe('Stick droit · Bouton 35');
    expect(lireEntree('js2_button56')).toBe('Joystick 2 · bouton 56');
    expect(lireEntree('mo1_maxis_x')).toBe('Souris · mouvement X');
  });
  it('lit la façon d\'appuyer dans le paquet du patch', () => {
    const action = paquet.actions.find((a) => a.carte === 'spaceship_movement' && a.id === 'v_autoland');
    expect(faconDe({ carte: 'spaceship_movement', action: 'v_autoland', entree: 'js1_button2' }, action, paquet)).toBe('maintien');
    expect(faconDe({ carte: 'x', action: 'y', entree: 'js1_button2', activation: 'double_tap' }, undefined, paquet)).toBe('double');
  });
});

describe('matériel et situations', () => {
  it('chaque bouton et chaque axe du SOL-R 2 n\'apparaît qu\'une fois', () => {
    const vus = SOLR2.flatMap((c) => c.parties.map((p) => `${p.genre}${p.numero}${p.butee ?? ''}`));
    expect(new Set(vus).size).toBe(vus.length);
    expect(SOLR2.flatMap((c) => c.parties).filter((p) => p.genre === 'bouton').map((p) => p.numero).sort((a, b) => a - b)).toEqual(Array.from({ length: 44 }, (_, i) => i + 1));
  });
  it('une carte du jeu n\'est rangée que dans une situation, et toutes les cartes réglables le sont', () => {
    const rangees = CONTEXTES.flatMap((c) => c.cartes);
    expect(new Set(rangees).size).toBe(rangees.length);
    const reglables = new Set(paquet.actions.map((a) => a.carte));
    expect([...reglables].filter((c) => !rangees.includes(c))).toEqual([]);
  });
});

describe('contrôles automatiques', () => {
  const constats = diagnostiquer(jeu, monter(gremlin), paquet, reference);
  const par = (g: string) => constats.filter((c) => c.genre === g);

  it('signale une action que le patch n\'a plus, et propose de la retirer', () => {
    expect(par('disparue')[0].liaisons.map((l) => l.action)).toEqual(['v_action_du_patch_d_avant']);
    expect(par('disparue')[0].correction).toEqual([{ type: 'oublier', carte: 'spaceship_movement', action: 'v_action_du_patch_d_avant' }]);
  });
  it('signale une entrée qu\'aucun bouton n\'envoie', () => {
    expect(par('orpheline')[0].liaisons.map((l) => l.entree)).toEqual(['js1_button99', 'js2_button1']);
  });
  it('ne confond pas appui, maintien et double appui sur un même bouton', () => {
    expect(par('doublon')).toEqual([]);
    const deux = lireCommandes(fixture('actionmaps.xml').replace('v_autoland', 'v_deploy_landing_system'));
    expect(diagnostiquer(deux, monter(gremlin), paquet).filter((c) => c.genre === 'doublon')[0].liaisons.map((l) => l.action)).toEqual(['v_retract_landing_system', 'v_deploy_landing_system']);
  });
  it('ne crie pas au loup : le jeu n\'écrit ni les commandes ni les inversions égales à ses réglages d\'origine', () => {
    // La référence pose la souris (maxis_x) et l'inversion mgv_move, toutes deux d'origine dans le jeu.
    expect(par('non_retenue')).toEqual([]);
    expect(par('inversion_perdue')).toEqual([]);
  });
  const comparer = (actuel: string, ref: string) => diagnostiquer(lireCommandes(actuel), monter(gremlin), paquet, lireCommandes(ref));
  const carte = (nom: string, action: string, entree: string) => `<actionmap name="${nom}"><action name="${action}"><rebind input="${entree}"/></action></actionmap>`;
  const avec = (f: string, ajout: string) => fixture(f).replace('<modifiers />', `<modifiers />${ajout}`);
  const de = (l: ReturnType<typeof diagnostiquer>, g: string) => l.filter((c) => c.genre === g);

  it('signale une commande d\'origine que le joueur a vidée ou changée', () => {
    const videe = comparer(avec('actionmaps.xml', carte('vehicle_general', 'v_view_yaw_mouse', 'mo1_ ')), fixture('profil.xml'));
    expect(de(videe, 'non_retenue')[0].liaisons.map((l) => l.action)).toEqual(['v_view_yaw_mouse']);
    expect(de(videe, 'non_retenue')[0].correction).toEqual([{ type: 'lier', carte: 'vehicle_general', action: 'v_view_yaw_mouse', entree: 'mo1_maxis_x' }]);
  });
  it('signale une vraie perte, et la même touche sur un autre joystick n\'est pas celle d\'origine', () => {
    const c = comparer(fixture('actionmaps.xml'), avec('profil.xml', carte('spaceship_movement', 'v_pitch', 'js2_y') + carte('seat_general', 'v_eject', 'js2_button56')));
    expect(de(c, 'non_retenue')[0].liaisons.map((l) => l.action)).toEqual(['v_pitch', 'v_eject']);
    expect(de(comparer(fixture('actionmaps.xml'), avec('profil.xml', carte('spaceship_movement', 'v_pitch', 'js1_y'))), 'non_retenue')).toEqual([]);
  });
  it('ne réclame pas une commande du profil que le patch n\'a plus', () => {
    expect(de(comparer(fixture('actionmaps.xml'), avec('profil.xml', carte('spaceship_docking', 'v_invoke_docking', 'js1_button35'))), 'non_retenue')).toEqual([]);
  });
  it('met à part les commandes que le jeu efface à chaque chargement de profil, sans proposer de profil', () => {
    const c = comparer(fixture('actionmaps.xml'), avec('profil.xml', carte('vehicle_mfd', 'v_mfd_movement_up_long', 'js2_button17')));
    expect(de(c, 'non_retenue')).toEqual([]);
    expect(de(c, 'effacee')[0].liaisons.map((l) => l.action)).toEqual(['v_mfd_movement_up_long']);
    expect(de(c, 'effacee')[0].correction).toBeUndefined();
  });
  it('compare les inversions effectives, dans les deux sens', () => {
    const sans = fixture('profil.xml').replace('<mgv_move invert="1" />', '<mgv_move invert="0" /><flight_move_pitch invert="1" />');
    const d = de(comparer(fixture('actionmaps.xml'), sans), 'inversion_perdue');
    expect(d).toHaveLength(1);
    expect(d[0].detail).toContain('à inverser : flight_move_pitch');
    expect(d[0].detail).toContain('à ne plus inverser : mgv_move');
  });
  it('les problèmes passent avant les remarques', () => {
    expect(constats.map((c) => c.gravite)).toEqual([...constats.map((c) => c.gravite)].sort((a, b) => (a === b ? 0 : a === 'probleme' ? -1 : 1)));
  });
});

describe('recherche', () => {
  it('trouve en français sans accents, en anglais, et par les mots des joueurs', () => {
    expect(chercher('ejecter', paquet, []).some((a) => a.id === 'v_eject')).toBe(true);
    expect(chercher('landing gear', paquet, []).some((a) => a.id === 'v_toggle_landing_system')).toBe(true);
    expect(chercher('train', paquet, []).some((a) => a.id === 'v_toggle_landing_system')).toBe(true);
  });
  it('trouve par le bouton du joueur', () => {
    expect(chercher('bouton 56', paquet, [{ carte: 'seat_general', action: 'v_eject', entree: 'js2_button56' }]).map((a) => a.id)).toEqual(['v_eject']);
  });
});

describe('priorité des libellés', () => {
  const action = { carte: 'c', id: 'v_set_truc_mode', nom_fr: null, nom_en: 'Set Truc', aide_en: null, clavier: null, souris: null };
  const avecCarte = (nom_fr: string | null, nom_en: string | null) => ({ ...paquet, cartes: [{ id: 'c', nom_fr, nom_en }], actions: [action] });

  it('jeu, puis app, puis anglais, puis identifiant mis en forme', () => {
    chargerLibellesApp({ actions: { 'c/v_set_truc_mode': 'Truc (app)' }, cartes: { c: 'Carte (app)' } });
    expect(nomAction({ ...action, nom_fr: 'Truc (jeu)' })).toBe('Truc (jeu)');
    expect(nomAction(action)).toBe('Truc (app)');
    expect(nomCarte(avecCarte('Carte (jeu)', 'Card'), 'c')).toBe('Carte (jeu)');
    expect(nomCarte(avecCarte(null, 'Card'), 'c')).toBe('Carte (app)');
    chargerLibellesApp({ actions: {}, cartes: {} });
    expect(nomAction(action)).toBe('Set Truc');
    expect(nomAction({ ...action, nom_en: '' })).toBe('Set truc mode');
    expect(nomCarte(avecCarte(null, 'Card'), 'c')).toBe('Card');
    expect(nomCarte(avecCarte(null, null), 'c')).toBe('C');
  });
  it('la recherche accepte le libellé de l’app et le nom anglais', () => {
    chargerLibellesApp({ actions: { 'c/v_set_truc_mode': 'Passer en mode Machin' }, cartes: {} });
    for (const q of ['machin', 'set truc']) expect(chercher(q, avecCarte(null, null), [])).toEqual([action]);
    chargerLibellesApp({ actions: {}, cartes: {} });
  });
});
