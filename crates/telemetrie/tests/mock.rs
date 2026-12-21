//! Bout en bout contre le faux jeu du SDK (sc-telemetry-mock) : connexion, mot de passe, aperçu.

use std::time::Duration;

use sc_telemetry_client::{ContractLatch, Passphrase};
use sc_telemetry_mock::MockServer;
use sc_telemetry_proto::v1::{
    ActorFrame, ActorLocation, ActorState, GameFrame, GameState, LocationName,
    TelemetryStreamResponse,
};
use telemetrie::{demarrer, Apercu, EtatConnexion};

fn nom(n: &str) -> LocationName {
    LocationName {
        id: n.to_lowercase(),
        display_name: n.to_owned(),
    }
}

fn trame() -> TelemetryStreamResponse {
    TelemetryStreamResponse {
        game: Some(GameFrame {
            state: GameState::InGame as i32,
            ..Default::default()
        }),
        actor: Some(ActorFrame {
            state: Some(ActorState {
                uec_balance: 1_234_567,
                crime_stat: 0,
                location: Some(ActorLocation {
                    hierarchy: vec![nom("Stanton"), nom("Hurston"), nom("Lorville")],
                    jurisdiction: Some(nom("Hurston Dynamics")),
                    armistice_zone: true,
                }),
                ..Default::default()
            }),
            ..Default::default()
        }),
        ..Default::default()
    }
}

#[tokio::test]
async fn recoit_le_solde_et_le_lieu() {
    let jeu = MockServer::builder()
        .frames(vec![trame(); 50])
        .passphrase("secret")
        .start()
        .await;
    let (tache, mut rx) = demarrer(
        &jeu.addr().to_string(),
        Passphrase::parse("secret").unwrap(),
    );
    let trame = tokio::time::timeout(Duration::from_secs(10), async {
        loop {
            rx.frames.changed().await.unwrap();
            if let Some(t) = rx.frames.borrow_and_update().clone() {
                return t;
            }
        }
    })
    .await
    .expect("une trame en moins de 10 s");
    assert_eq!(
        EtatConnexion::from(&*rx.status.borrow()),
        EtatConnexion::Connectee
    );
    let a = Apercu::depuis_trame(&trame, &ContractLatch::default());
    assert!(a.en_jeu);
    assert_eq!(a.solde, Some(1_234_567));
    let lieu = a.lieu.unwrap();
    assert_eq!(lieu.chemin, ["Stanton", "Hurston", "Lorville"]);
    assert_eq!(lieu.juridiction.as_deref(), Some("Hurston Dynamics"));
    assert!(lieu.armistice);
    tache.abort();
}

#[tokio::test]
async fn mauvais_mot_de_passe_refuse() {
    let jeu = MockServer::builder()
        .frames(vec![trame(); 5])
        .passphrase("secret")
        .start()
        .await;
    let (tache, mut rx) = demarrer(&jeu.addr().to_string(), Passphrase::parse("faux").unwrap());
    let etat = tokio::time::timeout(Duration::from_secs(10), async {
        loop {
            let e = EtatConnexion::from(&*rx.status.borrow_and_update());
            if e == EtatConnexion::Refusee {
                return e;
            }
            rx.status.changed().await.unwrap();
        }
    })
    .await
    .expect("refus en moins de 10 s");
    assert_eq!(etat, EtatConnexion::Refusee);
    tache.abort();
}
