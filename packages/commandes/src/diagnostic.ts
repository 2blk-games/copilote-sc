// Contrôles automatiques des commandes du joueur : ce qui ne peut pas marcher, et ce qui mérite un coup d'œil.
import { cle, decouper, estVide, type FichierCommandes, type Liaison, type Modification } from './actionmaps';
import { croiser, faconDe, indexActions, type Montage, type PaquetCommandes } from './croisement';

export interface Constat {
  genre: 'disparue' | 'orpheline' | 'doublon' | 'non_retenue' | 'inversion_perdue';
  gravite: 'probleme' | 'a_voir';
  titre: string;
  detail: string;
  liaisons: Liaison[];
  /** Ce que l'app propose d'écrire dans un nouveau profil pour corriger. */
  correction?: Modification[];
}

const memeLiaison = (a: Liaison | undefined, b: Liaison) =>
  !!a && a.entree === b.entree && (a.activation ?? '') === (b.activation ?? '') && (a.multiTap ?? 1) === (b.multiTap ?? 1);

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
    const perdues = reference.liaisons.filter((l) => !estVide(l.entree) && !(actuelles.get(cle(l)) ?? []).some((x) => memeLiaison(x, l)));
    if (perdues.length)
      constats.push({
        genre: 'non_retenue', gravite: 'probleme',
        titre: `${perdues.length} commande${perdues.length > 1 ? 's' : ''} du profil « ${reference.nom ?? 'de référence'} » manque${perdues.length > 1 ? 'nt' : ''} dans le jeu`,
        detail: 'Le profil les contient, mais pas le fichier que le jeu applique : soit le profil n\'a pas été chargé depuis, soit le jeu ne les a pas retenues, soit tu les as changées en jeu.',
        liaisons: perdues,
        correction: perdues.map((l) => ({ type: 'lier', carte: l.carte, action: l.action, entree: l.entree, ...(l.activation ? { activation: l.activation } : {}), ...(l.multiTap ? { multiTap: l.multiTap } : {}) })),
      });
    for (const s of reference.sticks) {
      const ici = courant.sticks.find((x) => x.instance === s.instance);
      const manque = s.inversions.filter((i) => !ici?.inversions.includes(i));
      if (manque.length)
        constats.push({
          genre: 'inversion_perdue', gravite: 'probleme',
          titre: `Inversion d'axe absente sur le joystick ${s.instance}`,
          detail: `Le profil « ${reference.nom ?? 'de référence'} » inverse ${manque.join(', ')}, pas le jeu. À régler dans le jeu : Options, Commandes, inversion des axes du joystick ${s.instance}.`,
          liaisons: [],
        });
    }
  }
  return constats.sort((a, b) => (a.gravite === b.gravite ? 0 : a.gravite === 'probleme' ? -1 : 1));
}
