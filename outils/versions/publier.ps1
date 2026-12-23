# Prépare une version installable par la mise à jour automatique (ADR 0010).
# Lancé par la CI sur Windows après la compilation signée. Écrit dans $Sortie :
#   copilote-sc_<version>_x64-setup.exe, son .sig et latest.json (lu par l'app).
param([string]$Depot, [string]$Sortie = 'versions')
$ErrorActionPreference = 'Stop'
$version = (Get-Content app/src-tauri/tauri.conf.json -Raw | ConvertFrom-Json).version
$exe = Get-ChildItem target/release/bundle/nsis/*-setup.exe | Select-Object -First 1
$sig = "$($exe.FullName).sig"
if (-not (Test-Path $sig)) { throw "Signature absente : la clé TAURI_SIGNING_PRIVATE_KEY n'a pas servi." }
New-Item -ItemType Directory -Force $Sortie | Out-Null
$nom = "copilote-sc_${version}_x64-setup.exe"
Copy-Item $exe.FullName "$Sortie/$nom"
Copy-Item $sig "$Sortie/$nom.sig"

# Notes : le résumé de cette version dans CHANGELOG.md (jusqu'au premier sous-titre « ### »), sans son titre.
$notes = ''
$lignes = Get-Content CHANGELOG.md -Encoding utf8
$dedans = $false
foreach ($l in $lignes) {
  if ($l -match '^## ') { if ($dedans) { break }; $dedans = $l -match "^## $([regex]::Escape($version))\b"; continue }
  if ($dedans -and $l -match '^### ') { break }
  if ($dedans) { $notes += "$l`n" }
}
$plateforme = @{ signature = (Get-Content $sig -Raw).Trim(); url = "https://github.com/$Depot/releases/download/v$version/$nom" }
$json = [ordered]@{
  version   = $version
  notes     = $notes.Trim()
  pub_date  = (Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ssZ')
  platforms = [ordered]@{ 'windows-x86_64' = $plateforme; 'windows-x86_64-nsis' = $plateforme }
}
$json | ConvertTo-Json -Depth 5 | Set-Content "$Sortie/latest.json" -Encoding utf8
"version=$version" | Out-File -Append -Encoding utf8 $env:GITHUB_OUTPUT
Write-Host "Version $version prête dans $Sortie"
