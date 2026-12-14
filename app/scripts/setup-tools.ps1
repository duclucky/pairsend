$ErrorActionPreference='Stop'
$project = Split-Path -Parent $PSScriptRoot
Set-Location -LiteralPath $project
New-Item -ItemType Directory -Force .tools | Out-Null
if (!(Test-Path .tools/gno-src)) {
  git -c advice.detachedHead=false clone --depth 1 --branch v1.8.0-rc.1 https://github.com/gnolang/gno.git .tools/gno-src
  if ($LASTEXITCODE) { throw 'Gno source download failed' }
}
$revision = git -C .tools/gno-src rev-parse HEAD
if ($revision -ne 'fc79041f4cd1a7b3ed4b316dc5ac14162eb78730') { throw 'Unexpected toolchain revision' }
$env:GOBIN = Join-Path $project '.tools/bin'
$env:GOCACHE = Join-Path $project '.tools/gocache'
$env:GOMODCACHE = Join-Path $project '.tools/gomod'
Push-Location .tools/gno-src
try {
  go install ./gnovm/cmd/gno ./gno.land/cmd/gnokey
  if ($LASTEXITCODE) { throw 'Gno CLI build failed' }
  Push-Location contribs/gnodev
  try {
    go install .
    if ($LASTEXITCODE) { throw 'gnodev build failed' }
  } finally { Pop-Location }
} finally { Pop-Location }
Write-Output 'Pinned local Gno tools built.'

