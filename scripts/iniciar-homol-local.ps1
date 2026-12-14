$ErrorActionPreference = 'Stop'
Push-Location (Split-Path -Parent $PSScriptRoot)
try {
    & npm.cmd run dev:homol
    if ($LASTEXITCODE -ne 0) { throw "Falha ao iniciar HML: $LASTEXITCODE" }
} finally { Pop-Location }
