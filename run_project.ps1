$ErrorActionPreference = 'Stop'

function Write-Info($Message) { Write-Host "[INFO] $Message" -ForegroundColor Cyan }
function Write-Ok($Message) { Write-Host "[OK] $Message" -ForegroundColor Green }

$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $Root

$StartScript = Join-Path $Root 'start_besser.py'
$BesserPython = Join-Path $Root 'BESSER\venv\Scripts\python.exe'
$AgentPython = Join-Path $Root 'modeling-agent\venv\Scripts\python.exe'

function Get-PythonCommand {
    if (Get-Command py -ErrorAction SilentlyContinue) {
        return @('py', '-3.12')
    }

    if (Get-Command python -ErrorAction SilentlyContinue) {
        return @('python')
    }

    throw 'No se encontró Python en PATH. Instala Python 3.10+ o habilita el launcher `py`.'
}

if (-not (Test-Path $StartScript)) {
    throw "No se encontró el archivo de arranque: $StartScript"
}

if (-not (Test-Path $BesserPython) -or -not (Test-Path $AgentPython)) {
    throw 'Faltan entornos virtuales. Ejecuta primero .\init_project.ps1'
}

$PythonCommand = Get-PythonCommand

Write-Info 'Lanzando Backend + Frontend + Modeling Agent...'

if ($PythonCommand.Count -eq 2) {
    & $PythonCommand[0] $PythonCommand[1] $StartScript
} else {
    & $PythonCommand[0] $StartScript
}

Write-Ok 'Script de ejecución finalizado.'
