//! Allège un modèle à la main : `cargo run --release -p modele3d --example alleger -- <entrée.glb> <sortie.glb>`
fn main() {
    let a: Vec<String> = std::env::args().skip(1).collect();
    let avant = std::fs::read(&a[0]).expect("modèle illisible");
    let debut = std::time::Instant::now();
    let (apres, bilan) = modele3d::alleger(&avant).expect("modèle refusé");
    println!(
        "{} : {} -> {} Mo, {bilan:?}, {} ms",
        a[0],
        avant.len() / 1_000_000,
        apres.len() / 1_000_000,
        debut.elapsed().as_millis()
    );
    std::fs::write(&a[1], apres).expect("écriture impossible");
}
