$ErrorActionPreference = "Stop"
$InstallDir = if ($env:TOKENGUARD_HOME) { $env:TOKENGUARD_HOME } else { Join-Path $HOME ".tokenguard" }
Write-Host "Installing TokenGuard into $InstallDir ..."

if (Test-Path (Join-Path $InstallDir ".git")) {
  git -C $InstallDir pull --ff-only --quiet
} else {
  if (Test-Path $InstallDir) { Remove-Item -Recurse -Force $InstallDir }
  git clone --depth 1 --quiet https://github.com/cltstl543/tokenguard.git $InstallDir
}

node (Join-Path $InstallDir "bin\tokenguard.js") install --target all
Write-Host ""
Write-Host "TokenGuard installed! Scan any repo:"
Write-Host "  node `"$InstallDir\bin\tokenguard.js`" scan ."
