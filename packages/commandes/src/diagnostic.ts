// Contrôles automatiques des commandes du joueur : ce qui ne peut pas marcher, et ce qui mérite un coup d'œil.
import { cle, decouper, estVide, type FichierCommandes, type Liaison, type Modification } from './actionmaps';
import { croiser, faconDe, indexActions, type ActionJeu, type Montage, type PaquetCommandes } from './croisement';

export interface Constat {
  genre: 'disparue' | 'orpheline' | 'doublon' | 'non_retenue' | 'effacee' | 'inversion_perdue';
  gravite: 'probleme' | 'a_voir';
  titre: string;
  detail: string;
  liaisons: Liaison[];
  /** Ce que l'app propose d'écrire dans un nouveau profil pour corriger. */
  correction?: Modification[];
}

const memeLiaison = (a: Liaison | undefined, b: Liaison) =>
  !!a && a.entree === b.entree && (a.activation ?? '') === (b.activation ?? '') && (a.multiTap ?? 1) === (b.multiTap ?? 1);

/**
 * La commande est-elle celle du jeu d'origine ? Le jeu n'écrit pas ces lignes dans actionmaps.xml :
 * leur absence veut dire « réglage d'origine », pas « perdue ». L'origine vise le premier périphérique.
 */
function estOrigine(l: Liaison, a: ActionJeu | undefined): boolean {
  const e = decouper(l.entree);
  if (!a || !e || e.instance !== 1 || (l.multiTap ?? 1) !== 1 || (l.activation && l.activation !== a.activation)) return false;
  const origine = { kb: a.clavier, mo: a.souris, js: a.joystick }[e.p];
  return !!origine && origine === e.touche;
}

export function diagnostiquer(courant: FichierCommandes, montage: Montage, paquet: PaquetCommandes, reference?: FichierCommandes | null): Constat[] {
  const constats: Constat[] = [];
  const actions = indexActions(paquet);
  const connues = new Set([...actions.keys(), ...(paquet.internes ?? []).map(([c, a]) => `${c}/${a}`)]);

  // 1. Commandes réglées sur une action que ce patch n'a plus.
  const disparues = courant.liaisons.filter((l) => !estVide(l.entree) && !connues.has(cle(l)));
  if (disparues.length)
    constats.push({
      genre: 'disparue', gravite: 'probleme',
      titre: `${disparues.length} commande${disparues.length > 1 ? 's' : ''} n'existe${disparues.length > 1 ? 'nt' : ''} plus en ${paquet.version_jeu}`,
      detail: 'Le jeu ignore ces lignes : l\'action a été renommée, déplacée ou retirée. Cherche son nouveau nom et pose-la sur le même bouton.',
      liaisons: disparues,
      correction: [...new Set(disparues.map(cle))].map((k) => ({ type: 'oublier', carte: k.split('/')[0], action: k.split('/')[1] })),
    });

  // 2. Entrées joystick qu'aucun bouton n'envoie.
  const t = croiser(montage, courant.liaisons, paquet);
  if (montage.gremlin && t.orphelines.length)
    constats.push({
      genre: 'orpheline', gravite: 'a_voir',
      titre: `${t.orphelines.length} commande${t.orphelines.length > 1 ? 's' : ''} sur une entrée qu'aucun bouton n'envoie`,
      detail: 'Le jeu attend un bouton vJoy que ton profil Joystick Gremlin n\'envoie jamais. Ces commandes ne peuvent pas partir des sticks.',
      liaisons: t.orphelines,
    });

  // 3. Deux actions de la même carte sur le même bouton et la même façon d'appuyer.
  const groupes = new Map<string, Liaison[]>();
  for (const l of courant.liaisons) {
    if (estVide(l.entree) || decouper(l.entree)?.p !== 'js') continue;
    const k = `${l.carte}|${l.entree}|${faconDe(l, actions.get(cle(l)), paquet)}`;
    groupes.set(k, [...(groupes.get(k) ?? []), l]);
  }
  for (const g of groupes.values())
    if (g.length > 1)
      constats.push({
        genre: 'doublon', gravite: 'a_voir',
        titre: `${g.length} actions partent ensemble`,
        detail: 'Même situation de jeu, même bouton, même façon d\'appuyer : elles se déclenchent en même temps. C\'est parfois voulu (deux actions qui vont de pair).',
        liaisons: g,
      });

  // 4. Ce que le jeu n'a pas gardé du profil de référence.
  if (reference) {
    const actuelles = new Map<string, Liaison[]>();
    for (const l of courant.liaisons) actuelles.set(cle(l), [...(actuelles.get(cle(l)) ?? []), l]);
    const perdues = reference.liaisons.filter((l) => {
      // Vide, ou disparue du jeu depuis ce profil : rien à remettre.
      if (estVide(l.entree) || !connues.has(cle(l))) return false;
      const ici = actuelles.get(cle(l)) ?? [];
      if (ici.some((x) => memeLiaison(x, l))) return false;
      // Aucune ligne pour ce genre de périphérique : le jeu applique son réglage d'origine.
      const reglee = ici.some((x) => decouper(x.entree)?.p === decouper(l.entree)?.p);
      return reglee || !estOrigine(l, actions.get(cle(l)));
    });
    // Une carte effacée par le jeu l'est en entier ; s'il en reste des lignes, c'est un écart ordinaire.
    const cartesEffacees = new Set((paquet.cartes_effacees?.cartes ?? []).filter((c) => !courant.liaisons.some((l) => l.carte === c && !estVide(l.entree))));
    const effacees = perdues.filter((l) => cartesEffacees.has(l.carte));
    const manquantes = perdues.filter((l) => !cartesEffacees.has(l.carte));
    if (effacees.length)
      constats.push({
        genre: 'effacee', gravite: 'probleme',
        titre: `${effacees.length} commande${effacees.length > 1 ? 's' : ''} effacée${effacees.length > 1 ? 's' : ''} par le jeu au chargement du profil`,
        detail: 'C\'est un défaut connu du jeu : il vide ces commandes à chaque chargement de profil, donc un nouveau profil n\'y changerait rien. À reposer à la main dans le jeu (Options, Commandes), après avoir chargé ton profil.',
        liaisons: effacees,
      });
    if (manquantes.length)
      constats.push({
        genre: 'non_retenue', gravite: 'probleme',
        titre: `${manquantes.length} commande${manquantes.length > 1 ? 's' : ''} du profil « ${reference.nom ?? 'de référence'} » manque${manquantes.length > 1 ? 'nt' : ''} dans le jeu`,
        detail: 'Le profil les contient, mais pas le fichier que le jeu applique : soit le profil n\'a pas été chargé depuis, soit le jeu ne les a pas retenues, soit tu les as changées en jeu.',
        liaisons: manquantes,
        correction: manquantes.map((l) => ({ type: 'lier', carte: l.carte, action: l.action, entree: l.entree, ...(l.activation ? { activation: l.activation } : {}), ...(l.multiTap ? { multiTap: l.multiTap } : {}) })),
      });
    const origine = new Set(paquet.inversions_origine?.axes ?? []);
    for (const s of reference.sticks) {
      const ici = courant.sticks.find((x) => x.instance === s.instance);
      const ecarts = Object.entries(s.inversions).filter(([axe, voulu]) => (ici?.inversions[axe] ?? origine.has(axe)) !== voulu);
      if (!ecarts.length) continue;
      const liste = (voulu: boolean) => ecarts.filter(([, v]) => v === voulu).map(([axe]) => axe).join(', ');
      const consignes = [liste(true) && `à inverser : ${liste(true)}`, liste(false) && `à ne plus inverser : ${liste(false)}`].filter(Boolean);
      constats.push({
        genre: 'inversion_perdue', gravite: 'probleme',
        titre: `Inversion d'axe différente sur le joystick ${s.instance}`,
        detail: `Le jeu ne suit pas le profil « ${reference.nom ?? 'de référence'} » (${consignes.join(' ; ')}). À régler dans le jeu : Options, Commandes, inversion des axes du joystick ${s.instance}.`,
        liaisons: [],
      });
    }
  }
  return constats.sort((a, b) => (a.gravite === b.gravite ? 0 : a.gravite === 'probleme' ? -1 : 1));
}
