//! Journal d'événements unique (ADR 0002), dans un fichier SQLite local.
//!
//! - Chaque source (Game.log, télémétrie…) écrit des [`NouvelEvenement`] datés.
//! - Un événement déjà connu est ignoré : relire un journal ou réimporter `logbackups` ne crée pas
//!   de doublon. Si une règle plus récente en dit plus sur la même ligne, il est complété sur place.
//! - Les trackers (livre de comptes, missions, sessions) sont des lectures de ce journal.

use std::path::Path;

use rusqlite::{params, Connection, OptionalExtension};
use serde::Serialize;

#[derive(Debug, thiserror::Error)]
pub enum Erreur {
    #[error("base SQLite : {0}")]
    Sqlite(#[from] rusqlite::Error),
    #[error("JSON : {0}")]
    Json(#[from] serde_json::Error),
}

pub type Resultat<T> = Result<T, Erreur>;

/// Un événement à écrire.
#[derive(Clone, Debug, PartialEq)]
pub struct NouvelEvenement {
    pub ts_ms: i64,
    /// `gamelog`, `telemetrie`, `app`…
    pub source: String,
    /// Type d'événement (pour le Game.log : l'id de la règle).
    pub genre: String,
    /// Version du jeu au moment de l'événement, si connue.
    pub version_jeu: Option<String>,
    /// Contenu, en JSON.
    pub donnees: serde_json::Value,
}

impl NouvelEvenement {
    /// Clé d'unicité : la même chose vue deux fois au même instant est le même événement.
    fn cle(&self) -> String {
        format!(
            "{}|{}|{}|{}",
            self.source, self.ts_ms, self.genre, self.donnees
        )
    }
}

/// Un événement lu dans le journal.
#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Evenement {
    pub id: i64,
    pub ts_ms: i64,
    pub source: String,
    pub genre: String,
    pub version_jeu: Option<String>,
    pub donnees: serde_json::Value,
}

/// Migrations, dans l'ordre. `PRAGMA user_version` dit combien sont appliquées.
const MIGRATIONS: &[&str] = &[
    r#"
CREATE TABLE evenements (
    id          INTEGER PRIMARY KEY,
    ts_ms       INTEGER NOT NULL,
    source      TEXT    NOT NULL,
    genre       TEXT    NOT NULL,
    version_jeu TEXT,
    donnees     TEXT    NOT NULL,
    cle         TEXT    NOT NULL UNIQUE
);
CREATE INDEX evenements_ts ON evenements (ts_ms);
CREATE INDEX evenements_genre ON evenements (genre, ts_ms);
CREATE TABLE meta (cle TEXT PRIMARY KEY, valeur TEXT NOT NULL);
"#,
    // Performances du jeu : à part des événements, une ligne par minute noierait le journal.
    r#"
CREATE TABLE mesures (
    ts_ms       INTEGER PRIMARY KEY,
    genre       TEXT    NOT NULL,
    version_jeu TEXT,
    donnees     TEXT    NOT NULL
);
CREATE INDEX mesures_genre ON mesures (genre, ts_ms);
"#,
];

/// Vrai si `a` dit tout ce que dit `b` (mêmes champs, mêmes valeurs, dans n'importe quel ordre).
fn contient(a: &serde_json::Value, b: &serde_json::Value) -> bool {
    match (a.as_object(), b.as_object()) {
        // Un objet vide ne prouve rien : deux événements sans contenu sont le même, sinon non.
        (Some(a), Some(b)) => {
            b.is_empty() == a.is_empty() && b.iter().all(|(cle, v)| a.get(cle) == Some(v))
        }
        _ => a == b,
    }
}

/// Une mesure de performances du jeu. Reste sur le PC, comme le journal.
#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Mesure {
    pub ts_ms: i64,
    pub genre: String,
    pub version_jeu: Option<String>,
    pub donnees: serde_json::Value,
}

pub struct Journal {
    db: Connection,
}

impl Journal {
    /// Ouvre (ou crée) le journal et applique les migrations manquantes.
    pub fn ouvrir(chemin: &Path) -> Resultat<Self> {
        Self::preparer(Connection::open(chemin)?)
    }

    /// Journal en mémoire, pour les tests.
    pub fn en_memoire() -> Resultat<Self> {
        Self::preparer(Connection::open_in_memory()?)
    }

    fn preparer(db: Connection) -> Resultat<Self> {
        // WAL : les lectures de l'interface ne bloquent pas les écritures du moteur.
        db.pragma_update(None, "journal_mode", "WAL")?;
        db.pragma_update(None, "synchronous", "NORMAL")?;
        db.pragma_update(None, "foreign_keys", "ON")?;
        db.busy_timeout(std::time::Duration::from_secs(5))?;
        // L'app se ferme sans passer par la fermeture de SQLite : sans ceci, tout resterait dans le
        // fichier `-wal`, et une copie de `journal.sqlite` seul serait vide.
        let _ = db.query_row("PRAGMA wal_checkpoint(PASSIVE)", [], |_| Ok(()));
        let faites: usize = db.pragma_query_value(None, "user_version", |r| r.get(0))?;
        for (i, sql) in MIGRATIONS.iter().enumerate().skip(faites) {
            db.execute_batch(&format!(
                "BEGIN; {sql} PRAGMA user_version = {}; COMMIT;",
                i + 1
            ))?;
        }
        Ok(Self { db })
    }

    /// Ajoute des événements en une transaction. Renvoie le nombre de nouveaux : les doublons sont
    /// ignorés, et un événement relu avec des champs en plus complète celui qui est déjà là.
    pub fn ajouter(&mut self, evenements: &[NouvelEvenement]) -> Resultat<usize> {
        if evenements.is_empty() {
            return Ok(0);
        }
        let tx = self.db.transaction()?;
        let mut ajoutes = 0;
        {
            let mut st = tx.prepare_cached(
                "INSERT OR IGNORE INTO evenements (ts_ms, source, genre, version_jeu, donnees, cle)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
            )?;
            let mut meme_instant = tx.prepare_cached(
                "SELECT id, donnees FROM evenements WHERE ts_ms = ?1 AND source = ?2 AND genre = ?3",
            )?;
            let mut completer =
                tx.prepare_cached("UPDATE evenements SET donnees = ?1, cle = ?2 WHERE id = ?3")?;
            'evenements: for e in evenements {
                let connus = meme_instant
                    .query_map(params![e.ts_ms, e.source, e.genre], |r| {
                        Ok((r.get::<_, i64>(0)?, r.get::<_, String>(1)?))
                    })?
                    .collect::<Result<Vec<_>, _>>()?;
                for (id, donnees) in connus {
                    let connu: serde_json::Value = serde_json::from_str(&donnees)?;
                    if contient(&connu, &e.donnees) {
                        continue 'evenements;
                    }
                    if contient(&e.donnees, &connu) {
                        completer.execute(params![e.donnees.to_string(), e.cle(), id])?;
                        continue 'evenements;
                    }
                }
                ajoutes += st.execute(params![
                    e.ts_ms,
                    e.source,
                    e.genre,
                    e.version_jeu,
                    e.donnees.to_string(),
                    e.cle()
                ])?;
            }
        }
        tx.commit()?;
        Ok(ajoutes)
    }

    /// Les `n` derniers événements, du plus récent au plus ancien, éventuellement d'un seul genre.
    pub fn derniers(&self, n: usize, genre: Option<&str>) -> Resultat<Vec<Evenement>> {
        let mut st = self.db.prepare_cached(
            "SELECT id, ts_ms, source, genre, version_jeu, donnees FROM evenements
             WHERE ?1 IS NULL OR genre = ?1 ORDER BY ts_ms DESC, id DESC LIMIT ?2",
        )?;
        let lignes = st.query_map(params![genre, n as i64], |r| {
            Ok((
                r.get(0)?,
                r.get(1)?,
                r.get(2)?,
                r.get(3)?,
                r.get(4)?,
                r.get::<_, String>(5)?,
            ))
        })?;
        let mut v = Vec::new();
        for l in lignes {
            let (id, ts_ms, source, genre, version_jeu, donnees) = l?;
            v.push(Evenement {
                id,
                ts_ms,
                source,
                genre,
                version_jeu,
                donnees: serde_json::from_str(&donnees)?,
            });
        }
        Ok(v)
    }

    /// Nombre d'événements par genre (pour l'écran Journal).
    pub fn compter_par_genre(&self) -> Resultat<Vec<(String, i64)>> {
        let mut st = self.db.prepare_cached(
            "SELECT genre, COUNT(*) FROM evenements GROUP BY genre ORDER BY COUNT(*) DESC",
        )?;
        let v = st
            .query_map([], |r| Ok((r.get(0)?, r.get(1)?)))?
            .collect::<Result<_, _>>()?;
        Ok(v)
    }

    /// Nombre d'événements par genre dans `[debut, fin[` (ms depuis l'époque Unix).
    pub fn compter_entre(&self, debut: i64, fin: i64) -> Resultat<Vec<(String, i64)>> {
        let mut st = self.db.prepare_cached(
            "SELECT genre, COUNT(*) FROM evenements WHERE ts_ms >= ?1 AND ts_ms < ?2 GROUP BY genre",
        )?;
        let v = st
            .query_map([debut, fin], |r| Ok((r.get(0)?, r.get(1)?)))?
            .collect::<Result<_, _>>()?;
        Ok(v)
    }

    /// Heure du plus ancien événement ; `None` si le journal est vide.
    /// Garde une mesure de performances (`minute` ou `essai`).
    pub fn ajouter_mesure(&self, m: &Mesure) -> Resultat<()> {
        self.db.execute(
            "INSERT OR REPLACE INTO mesures (ts_ms, genre, version_jeu, donnees) VALUES (?1, ?2, ?3, ?4)",
            params![m.ts_ms, m.genre, m.version_jeu, m.donnees.to_string()],
        )?;
        Ok(())
    }

    /// Les `n` dernières mesures d'un genre, de la plus récente à la plus ancienne.
    pub fn mesures(&self, genre: &str, n: usize) -> Resultat<Vec<Mesure>> {
        let mut st = self.db.prepare_cached(
            "SELECT ts_ms, genre, version_jeu, donnees FROM mesures
             WHERE genre = ?1 ORDER BY ts_ms DESC LIMIT ?2",
        )?;
        let lignes = st.query_map(params![genre, n as i64], |r| {
            Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get::<_, String>(3)?))
        })?;
        let mut v = Vec::new();
        for l in lignes {
            let (ts_ms, genre, version_jeu, donnees) = l?;
            v.push(Mesure {
                ts_ms,
                genre,
                version_jeu,
                donnees: serde_json::from_str(&donnees)?,
            });
        }
        Ok(v)
    }

    pub fn effacer_mesures(&self, genre: &str) -> Resultat<usize> {
        Ok(self
            .db
            .execute("DELETE FROM mesures WHERE genre = ?1", [genre])?)
    }

    pub fn premier_ts(&self) -> Resultat<Option<i64>> {
        Ok(self
            .db
            .query_row("SELECT MIN(ts_ms) FROM evenements", [], |r| r.get(0))?)
    }

    pub fn total(&self) -> Resultat<i64> {
        Ok(self
            .db
            .query_row("SELECT COUNT(*) FROM evenements", [], |r| r.get(0))?)
    }

    /// Petites valeurs persistantes (ex. fichiers de `logbackups` déjà importés).
    pub fn meta(&self, cle: &str) -> Resultat<Option<String>> {
        Ok(self
            .db
            .query_row("SELECT valeur FROM meta WHERE cle = ?1", [cle], |r| {
                r.get(0)
            })
            .optional()?)
    }

    pub fn ecrire_meta(&self, cle: &str, valeur: &str) -> Resultat<()> {
        self.db.execute(
            "INSERT INTO meta (cle, valeur) VALUES (?1, ?2)
             ON CONFLICT (cle) DO UPDATE SET valeur = excluded.valeur",
            [cle, valeur],
        )?;
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn ev(ts: i64, genre: &str, d: serde_json::Value) -> NouvelEvenement {
        NouvelEvenement {
            ts_ms: ts,
            source: "gamelog".into(),
            genre: genre.into(),
            version_jeu: Some("5.0.0".into()),
            donnees: d,
        }
    }

    #[test]
    fn ajoute_sans_doublon_et_relit_dans_l_ordre() {
        let mut j = Journal::en_memoire().unwrap();
        let lot = [
            ev(1, "lieu_inventaire", json!({"code": "A"})),
            ev(2, "juridiction", json!({"nom": "UEE"})),
        ];
        assert_eq!(j.ajouter(&lot).unwrap(), 2);
        assert_eq!(j.ajouter(&lot).unwrap(), 0, "réimporter ne double rien");
        let d = j.derniers(10, None).unwrap();
        assert_eq!(d.iter().map(|e| e.ts_ms).collect::<Vec<_>>(), [2, 1]);
        assert_eq!(d[0].donnees, json!({"nom": "UEE"}));
        assert_eq!(j.derniers(10, Some("lieu_inventaire")).unwrap().len(), 1);
        assert_eq!(j.total().unwrap(), 2);
        assert_eq!(j.compter_par_genre().unwrap().len(), 2);
    }

    #[test]
    fn relire_avec_une_regle_plus_riche_complete_sans_doubler() {
        let mut j = Journal::en_memoire().unwrap();
        let ancien = ev(
            1,
            "achat_boutique",
            json!({"article": "smoothie", "prix": 7.0}),
        );
        let riche = ev(
            1,
            "achat_boutique",
            json!({"prix": 7.0, "objet": "0794", "article": "smoothie"}),
        );
        assert_eq!(j.ajouter(std::slice::from_ref(&ancien)).unwrap(), 1);
        assert_eq!(j.ajouter(std::slice::from_ref(&riche)).unwrap(), 0);
        assert_eq!(j.ajouter(&[ancien, riche.clone()]).unwrap(), 0);
        assert_eq!(j.derniers(10, None).unwrap()[0].donnees, riche.donnees);
        // Au même instant, un autre contenu reste un autre événement.
        let autre = ev(
            1,
            "achat_boutique",
            json!({"article": "glace", "prix": 7.0}),
        );
        assert_eq!(j.ajouter(&[autre]).unwrap(), 1);
    }

    #[test]
    fn les_mesures_ne_vont_pas_dans_le_journal() {
        let j = Journal::en_memoire().unwrap();
        for ts_ms in [1, 2] {
            j.ajouter_mesure(&Mesure {
                ts_ms,
                genre: "minute".into(),
                version_jeu: Some("5.0.205.51942".into()),
                donnees: json!({"imagesS": 60 + ts_ms}),
            })
            .unwrap();
        }
        let m = j.mesures("minute", 10).unwrap();
        assert_eq!(m.iter().map(|m| m.ts_ms).collect::<Vec<_>>(), [2, 1]);
        assert_eq!(m[0].donnees, json!({"imagesS": 62}));
        assert!(j.mesures("essai", 10).unwrap().is_empty());
        assert!(j.derniers(10, None).unwrap().is_empty());
        assert_eq!(j.effacer_mesures("minute").unwrap(), 2);
    }

    #[test]
    fn migrations_et_meta_persistent() {
        let chemin =
            std::env::temp_dir().join(format!("journal-test-{}.sqlite", std::process::id()));
        let _ = std::fs::remove_file(&chemin);
        {
            let mut j = Journal::ouvrir(&chemin).unwrap();
            j.ajouter(&[ev(5, "plan_recu", json!({"nom": "x"}))])
                .unwrap();
            j.ecrire_meta("import:a.log", "1").unwrap();
        }
        let j = Journal::ouvrir(&chemin).unwrap();
        assert_eq!(j.total().unwrap(), 1);
        assert_eq!(j.meta("import:a.log").unwrap().as_deref(), Some("1"));
        drop(j);
        for suffixe in ["", "-wal", "-shm"] {
            let _ = std::fs::remove_file(format!("{}{suffixe}", chemin.display()));
        }
    }
}
