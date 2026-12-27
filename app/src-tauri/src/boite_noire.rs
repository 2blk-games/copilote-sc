//! La boîte noire : les deux dernières minutes de vol gardées en mémoire, et la dernière minute écrite
//! sur le PC quand un vaisseau est perdu ou que le joueur meurt (ADR 0045).
//!
//! Coût : un relevé de quelques octets par réveil du moteur (quatre par seconde), rien sur le disque
//! tant qu'il n'y a pas de perte. Les relevés viennent de la télémétrie : ils ne quittent pas le PC
//! (licence du SDK, section 5).

use std::collections::VecDeque;
use std::sync::atomic::Ordering;
use std::sync::Arc;

use journal::{Journal, Mesure};
use serde::Serialize;
use serde_json::{json, Value};
use tauri::State;
use telemetrie::Apercu;

use crate::moteur::Partage;

/// Ce qu'un film montre avant la perte.
const AVANT_MS: i64 = 60_000;
/// Ce qu'il montre après, pour voir la fin.
const APRES_MS: i64 = 5_000;
/// Une mort dans ce délai après la perte du vaisseau est la même histoire : un seul film.
const MEME_HISTOIRE_MS: i64 = 60_000;
/// Une même mort arrive par la télémétrie puis par le Game.log.
const MEME_MORT_MS: i64 = 120_000;
/// De quoi couvrir la plus longue histoire.
const MEMOIRE_MS: i64 = AVANT_MS + MEME_HISTOIRE_MS + 2 * APRES_MS;
/// Quitter les commandes pour flotter dans le vide compte si la coque vient de perdre cette part.
const COQUE_PERDUE: f32 = 0.1;
const COMBAT_MS: i64 = 20_000;
/// Films gardés, en plus de ceux que le joueur a épinglés.
const FILMS: usize = 30;
const GENRE: &str = "perte";

/// Un relevé. Une valeur que le jeu ne donne pas est absente du fichier.
#[derive(Clone, Debug, Default, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Point {
    /// Millisecondes depuis la perte (négatif avant).
    pub t: i64,
    #[serde(skip_serializing_if = "Option::is_none")]
    contexte: Option<&'static str>,
    #[serde(skip_serializing_if = "Option::is_none")]
    coque: Option<f32>,
    /// Avant, arrière, gauche, droite (1, 2 ou 4 selon le vaisseau).
    #[serde(skip_serializing_if = "Vec::is_empty")]
    faces: Vec<f32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    boucliers_allumes: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    mode: Option<&'static str>,
    #[serde(skip_serializing_if = "Option::is_none")]
    vitesse: Option<u32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    sol: Option<i64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    g: Option<f32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    boost: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    missile: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    impact: Option<bool>,
    /// Leurres et brouilleurs restants, ensemble.
    #[serde(skip_serializing_if = "Option::is_none")]
    leurres: Option<u32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    sante: Option<f32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    oxygene: Option<f32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pouls: Option<u32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    exterieur: Option<i32>,
}

impl Point {
    fn depuis(a: &Apercu) -> Self {
        let v = a.vaisseau.as_ref();
        let vol = a.vol.as_ref();
        let pied = a.pied.as_ref();
        let alarmes = a.alarmes.as_ref();
        let allume = |x: &str| matches!(x, "mineur" | "majeur");
        Self {
            t: 0,
            contexte: a.contexte,
            coque: v.and_then(|v| v.coque),
            faces: v
                .and_then(|v| v.boucliers.as_ref())
                .map(|b| b.faces.clone())
                .unwrap_or_default(),
            boucliers_allumes: v
                .and_then(|v| v.energie.as_ref())
                .map(|e| e.generateurs_boucliers && e.emetteurs_boucliers),
            mode: v.and_then(|v| v.mode_maitre),
            vitesse: vol.map(|v| v.vitesse_ms),
            sol: vol.and_then(|v| v.altitude_radar_m).filter(|m| *m > 0),
            g: vol.and_then(|v| v.g),
            boost: vol.map(|v| v.boost_engage),
            missile: alarmes.map(|a| allume(a.misl)),
            impact: alarmes.map(|a| allume(a.hit)),
            leurres: a
                .armes
                .as_ref()
                .filter(|a| !a.leurres.is_empty())
                .map(|a| a.leurres.iter().map(|l| l.quantite).sum()),
            sante: pied.and_then(|p| p.sante),
            oxygene: pied.and_then(|p| p.oxygene),
            pouls: pied.map(|p| p.pouls_bpm).filter(|p| *p > 0),
            exterieur: pied.map(|p| p.exterieur_c),
        }
    }
}

/// Ce qui déclenche un film, du moins grave au plus grave.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Marque {
    /// Le joueur l'a demandé.
    Gardee,
    /// Commandes quittées pour le vide, en plein combat.
    Abandon,
    /// La coque du vaisseau piloté est tombée à zéro.
    Vaisseau,
    Mort,
}

/// Une perte, à noter dans le journal (l'historique la compte même sans film).
#[derive(Clone, Debug, PartialEq)]
pub struct Perte {
    pub ts_ms: i64,
    pub marque: Marque,
    /// Classe et nom du vaisseau piloté à ce moment.
    pub vaisseau: Option<(String, String)>,
    pub lieu: Vec<String>,
}

#[derive(Clone, Debug, PartialEq)]
pub struct Film {
    /// L'instant de la première perte : le zéro du film, et sa clé.
    pub ts_ms: i64,
    pub genre: Marque,
    pub donnees: Value,
}

struct Releve {
    ts_ms: i64,
    point: Point,
    vaisseau: Option<(String, String)>,
    lieu: Vec<String>,
}

#[derive(Default)]
pub struct BoiteNoire {
    releves: VecDeque<Releve>,
    /// Les pertes de l'histoire en cours, la première donnant le zéro du film.
    pertes: Vec<Perte>,
    /// Le film est à écrire quand cet instant est passé.
    ecrire_a: Option<i64>,
    /// Dernier compte d'événements de vie du SDK.
    vie: Option<u64>,
    /// Dernière mort retenue, d'où qu'elle vienne.
    mort: Option<i64>,
}

impl BoiteNoire {
    /// Le compteur de vies du SDK : vrai s'il annonce une mort jamais vue.
    /// Le premier compte lu sert de départ : ce qui est arrivé avant l'app n'a pas de film.
    pub fn mort_annoncee(&mut self, seq: u64, morte: bool) -> bool {
        self.vie.replace(seq).is_some_and(|avant| avant != seq) && morte
    }

    /// Un réveil du moteur, en partie ou non. Rend les pertes qu'il révèle.
    pub fn noter(&mut self, ts_ms: i64, a: Option<&Apercu>, morte: bool) -> Vec<Perte> {
        let mut neuves = Vec::new();
        if let Some(a) = a.filter(|a| a.en_jeu) {
            let releve = Releve {
                ts_ms,
                point: Point::depuis(a),
                vaisseau: a
                    .vaisseau
                    .as_ref()
                    .map(|v| (v.classe.clone(), v.nom.clone())),
                lieu: a
                    .lieu
                    .as_ref()
                    .map(|l| l.chemin.clone())
                    .unwrap_or_default(),
            };
            let marque = self
                .releves
                .back()
                .filter(|d| ts_ms - d.ts_ms < 2_000)
                .and_then(|d| self.juger(d, &releve));
            self.releves.push_back(releve);
            while self
                .releves
                .front()
                .is_some_and(|r| ts_ms - r.ts_ms > MEMOIRE_MS)
            {
                self.releves.pop_front();
            }
            neuves.extend(marque.and_then(|m| self.marquer(ts_ms, m)));
        }
        if morte {
            neuves.extend(self.marquer(ts_ms, Marque::Mort));
        }
        neuves
    }

    /// La mort lue dans le Game.log, pour le cas où la télémétrie ne l'a pas dite.
    pub fn mort_du_journal(&mut self, ts_ms: i64, maintenant: i64) -> Option<Perte> {
        // Au démarrage, l'app relit le journal depuis le début : une vieille mort n'a plus de relevés.
        if maintenant - ts_ms > AVANT_MS {
            return None;
        }
        self.marquer(ts_ms, Marque::Mort)
    }

    fn juger(&self, avant: &Releve, apres: &Releve) -> Option<Marque> {
        let meme = avant.vaisseau.is_some() && avant.vaisseau == apres.vaisseau;
        if meme && avant.point.coque? > 0.0 && apres.point.coque.is_some_and(|c| c <= 0.0) {
            return Some(Marque::Vaisseau);
        }
        let ejecte = avant.point.contexte == Some("pilote") && apres.point.contexte == Some("eva");
        let reste = avant.point.coque.filter(|_| ejecte)?;
        let haute = self
            .releves
            .iter()
            .filter(|r| apres.ts_ms - r.ts_ms <= COMBAT_MS && r.vaisseau == avant.vaisseau)
            .filter_map(|r| r.point.coque)
            .fold(reste, f32::max);
        // Une coque déjà à zéro a déjà été comptée.
        (reste > 0.0 && haute - reste >= COQUE_PERDUE).then_some(Marque::Abandon)
    }

    fn marquer(&mut self, ts_ms: i64, marque: Marque) -> Option<Perte> {
        if marque == Marque::Mort {
            if self.mort.is_some_and(|m| (ts_ms - m).abs() < MEME_MORT_MS) {
                return None;
            }
            self.mort = Some(ts_ms);
        }
        if self
            .pertes
            .first()
            .is_some_and(|p| ts_ms - p.ts_ms > MEME_HISTOIRE_MS)
        {
            self.pertes.clear();
        }
        // Le vaisseau tenu dans les secondes d'avant : à la mort, la trame n'en porte déjà plus.
        let pilote = self
            .releves
            .iter()
            .rev()
            .take_while(|r| ts_ms - r.ts_ms < 5_000)
            .find_map(|r| r.vaisseau.clone());
        let vaisseau = pilote.or_else(|| self.pertes.first().and_then(|p| p.vaisseau.clone()));
        // Après la mort, le jeu peut déjà donner l'hôpital : le lieu est celui d'avant la perte.
        let lieu = self
            .releves
            .iter()
            .rev()
            .find(|r| r.ts_ms < ts_ms && !r.lieu.is_empty())
            .map(|r| r.lieu.clone())
            .unwrap_or_default();
        let p = Perte {
            ts_ms,
            marque,
            vaisseau,
            lieu,
        };
        self.pertes.push(p.clone());
        self.ecrire_a = Some(ts_ms + APRES_MS);
        Some(p)
    }

    /// Le film à écrire, quand la fin est passée. Une suite de la même histoire rend un film de même
    /// clé, plus long, qui remplace le premier.
    pub fn film_pret(&mut self, maintenant: i64) -> Option<Film> {
        self.ecrire_a.filter(|t| maintenant >= *t)?;
        self.ecrire_a = None;
        self.monter(&self.pertes)
    }

    /// La minute qui vient de passer, sur demande du joueur.
    pub fn garder(&self, maintenant: i64) -> Option<Film> {
        let dernier = self.releves.back()?;
        self.monter(&[Perte {
            ts_ms: maintenant,
            marque: Marque::Gardee,
            vaisseau: dernier.vaisseau.clone(),
            lieu: dernier.lieu.clone(),
        }])
    }

    fn monter(&self, pertes: &[Perte]) -> Option<Film> {
        let zero = pertes.first()?.ts_ms;
        let points: Vec<Point> = self
            .releves
            .iter()
            .filter(|r| r.ts_ms >= zero - AVANT_MS)
            .map(|r| Point {
                t: r.ts_ms - zero,
                ..r.point.clone()
            })
            .collect();
        // Sans télémétrie, il n'y a rien à revoir.
        if points.len() < 8 {
            return None;
        }
        let vaisseau = pertes.iter().find_map(|p| p.vaisseau.as_ref());
        let genre = pertes.iter().map(|p| p.marque).max()?;
        Some(Film {
            ts_ms: zero,
            genre,
            donnees: json!({
                "genre": genre,
                "vaisseau": vaisseau.map(|v| &v.0),
                "nom": vaisseau.map(|v| &v.1),
                "lieu": pertes[0].lieu,
                "marques": pertes.iter().map(|p| json!({ "t": p.ts_ms - zero, "genre": p.marque })).collect::<Vec<_>>(),
                "note": "",
                "epingle": false,
                "points": points,
            }),
        })
    }
}

/// Écrit un film et efface les plus anciens, sauf ceux que le joueur a épinglés.
pub fn ecrire_film(j: &Journal, film: Film, version: Option<&str>) -> journal::Resultat<()> {
    j.ajouter_mesure(&Mesure {
        ts_ms: film.ts_ms,
        genre: GENRE.into(),
        version_jeu: version.map(str::to_owned),
        donnees: film.donnees,
    })?;
    let vieux = j
        .mesures(GENRE, usize::MAX >> 1)?
        .into_iter()
        .filter(|m| m.donnees["epingle"] != json!(true))
        .skip(FILMS);
    for m in vieux {
        j.effacer_mesure(GENRE, m.ts_ms)?;
    }
    Ok(())
}

type Appli<'a> = State<'a, Arc<Partage>>;

fn avec_journal<T>(
    p: &Partage,
    f: impl FnOnce(&Journal) -> journal::Resultat<T>,
) -> Result<T, String> {
    let j = p.journal.lock().unwrap();
    f(j.as_ref().ok_or("journal indisponible")?).map_err(|e| e.to_string())
}

/// Les films, du plus récent au plus ancien, sans leurs relevés.
#[tauri::command]
pub async fn lire_pertes(p: Appli<'_>) -> Result<Vec<Mesure>, String> {
    let mut v = avec_journal(&p, |j| j.mesures(GENRE, usize::MAX >> 1))?;
    for m in &mut v {
        if let Some(o) = m.donnees.as_object_mut() {
            o.remove("points");
        }
    }
    Ok(v)
}

#[tauri::command]
pub async fn lire_perte(p: Appli<'_>, ts_ms: i64) -> Result<Option<Mesure>, String> {
    avec_journal(&p, |j| j.mesure(GENRE, ts_ms))
}

/// Ce que le joueur ajoute à un film : une note, et s'il faut le garder pour de bon.
#[tauri::command]
pub async fn annoter_perte(
    p: Appli<'_>,
    ts_ms: i64,
    note: String,
    epingle: bool,
) -> Result<(), String> {
    avec_journal(&p, |j| {
        let Some(mut m) = j.mesure(GENRE, ts_ms)? else {
            return Ok(());
        };
        m.donnees["note"] = json!(note.chars().take(500).collect::<String>());
        m.donnees["epingle"] = json!(epingle);
        j.ajouter_mesure(&m)
    })
}

#[tauri::command]
pub async fn effacer_perte(p: Appli<'_>, ts_ms: i64) -> Result<(), String> {
    avec_journal(&p, |j| j.effacer_mesure(GENRE, ts_ms))
}

/// Garde la minute qui vient de passer. Rend la clé du film.
#[tauri::command]
pub async fn garder_minute(p: Appli<'_>) -> Result<i64, String> {
    if p.demo.load(Ordering::Relaxed) {
        return Err("La partie simulée n'est pas gardée.".into());
    }
    let film = p
        .boite_noire
        .lock()
        .unwrap()
        .garder(chrono::Utc::now().timestamp_millis())
        .ok_or("Rien à garder : la télémétrie du jeu n'a rien envoyé ces dernières minutes.")?;
    let (ts, version) = (film.ts_ms, p.etat.lock().unwrap().version_jeu.clone());
    avec_journal(&p, |j| ecrire_film(j, film, version.as_deref()))?;
    Ok(ts)
}

#[cfg(test)]
mod tests {
    use super::*;
    use telemetrie::{Boucliers, Lieu, Vaisseau};

    fn vol(contexte: &'static str, coque: Option<f32>) -> Apercu {
        Apercu {
            en_jeu: true,
            contexte: Some(contexte),
            lieu: Some(Lieu {
                chemin: vec!["Stanton".into(), "Daymar".into()],
                ..Default::default()
            }),
            vaisseau: coque.map(|c| Vaisseau {
                nom: "Drake Clipper".into(),
                classe: "DRAK_Clipper".into(),
                constructeur: String::new(),
                coque: Some(c),
                boucliers: Some(Boucliers {
                    niveau: c,
                    faces: vec![c; 4],
                }),
                energie: None,
                mode_maitre: Some("scm"),
                lumieres: false,
                portes: None,
            }),
            ..Default::default()
        }
    }

    /// Quatre relevés par seconde, de `de` à `a` (s) ; rend les pertes.
    fn jouer(b: &mut BoiteNoire, de: i64, a: i64, x: &Apercu) -> Vec<Perte> {
        (de * 4..a * 4)
            .flat_map(|q| b.noter(q * 250, Some(x), false))
            .collect()
    }

    #[test]
    fn la_perte_du_vaisseau_puis_la_mort_font_un_seul_film() {
        let mut b = BoiteNoire::default();
        assert!(jouer(&mut b, 0, 200, &vol("pilote", Some(1.0))).is_empty());
        let p = jouer(&mut b, 200, 203, &vol("pilote", Some(0.0)));
        assert_eq!(
            p.len(),
            1,
            "une coque qui reste à zéro ne compte qu'une fois"
        );
        assert_eq!(p[0].marque, Marque::Vaisseau);
        assert!(b.film_pret(203_000).is_none());
        jouer(&mut b, 203, 206, &vol("eva", None));
        let film = b.film_pret(205_250).unwrap();
        assert_eq!((film.ts_ms, film.genre), (200_000, Marque::Vaisseau));
        assert_eq!(film.donnees["points"][0]["t"], -60_000);
        assert_eq!(film.donnees["lieu"][1], "Daymar");

        let morts = b.noter(230_000, Some(&vol("eva", None)), true);
        assert_eq!(morts[0].vaisseau.as_ref().unwrap().0, "DRAK_Clipper");
        assert!(b.mort_du_journal(231_000, 231_500).is_none(), "même mort");
        let suite = b.film_pret(235_000).unwrap();
        assert_eq!((suite.ts_ms, suite.genre), (200_000, Marque::Mort));
        assert_eq!(suite.donnees["marques"][1]["t"], 30_000);
        assert_eq!(suite.donnees["points"][0]["t"], -60_000);
    }

    #[test]
    fn quitter_les_commandes_ne_compte_qu_en_plein_combat() {
        let mut b = BoiteNoire::default();
        jouer(&mut b, 0, 30, &vol("pilote", Some(0.6)));
        assert!(jouer(&mut b, 30, 60, &vol("eva", None)).is_empty());
        jouer(&mut b, 60, 70, &vol("pilote", Some(0.6)));
        jouer(&mut b, 70, 72, &vol("pilote", Some(0.3)));
        let p = jouer(&mut b, 72, 74, &vol("eva", None));
        assert_eq!(p[0].marque, Marque::Abandon);
        assert!(jouer(&mut b, 74, 80, &vol("pied", None)).is_empty());
    }

    #[test]
    fn la_mort_vient_du_sdk_ou_du_journal_jamais_deux_fois() {
        let mut b = BoiteNoire::default();
        assert!(!b.mort_annoncee(4, true), "arrivée avant l'app");
        assert!(!b.mort_annoncee(4, true));
        assert!(!b.mort_annoncee(5, false), "réapparition");
        assert!(b.mort_annoncee(6, true));
        // Relu au démarrage : trop vieux pour un film.
        assert!(b.mort_du_journal(0, 3_600_000).is_none());
        assert!(b.mort_du_journal(3_599_000, 3_600_000).is_some());
        // Aucun relevé : pas de film.
        assert!(b.film_pret(3_700_000).is_none());
        assert!(b.garder(3_700_000).is_none());
    }

    #[test]
    fn les_vieux_films_s_effacent_sauf_les_epingles() {
        let j = Journal::en_memoire().unwrap();
        for i in 0..(FILMS as i64 + 5) {
            let donnees = json!({ "epingle": i == 0, "points": [] });
            let film = Film {
                ts_ms: i,
                genre: Marque::Mort,
                donnees,
            };
            ecrire_film(&j, film, None).unwrap();
        }
        let v = j.mesures(GENRE, 1000).unwrap();
        assert_eq!(v.len(), FILMS + 1);
        assert_eq!(v.last().unwrap().ts_ms, 0);
        assert_eq!(v[FILMS - 1].ts_ms, 5);
    }
}
