$ErrorActionPreference = 'Stop'

function Write-Info($Message) { Write-Host "[INFO] $Message" -ForegroundColor Cyan }
function Write-Warn($Message) { Write-Host "[WARN] $Message" -ForegroundColor Yellow }
function Write-Success($Message) { Write-Host "[OK] $Message" -ForegroundColor Green }
function Write-Fail($Message) { Write-Host "[ERROR] $Message" -ForegroundColor Red }

$ProjectRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $ProjectRoot

$VenvDir = Join-Path $ProjectRoot 'venv'
$PythonExe = Join-Path $VenvDir 'Scripts\python.exe'
$ConfigExample = Join-Path $ProjectRoot 'config_example.yaml'
$ConfigFile = Join-Path $ProjectRoot 'config.yaml'
$EnvExample = Join-Path $ProjectRoot '.env.example'
$EnvFile = Join-Path $ProjectRoot '.env'
$Requirements = Join-Path $ProjectRoot 'requirements.txt'
$Entrypoint = Join-Path $ProjectRoot 'modeling_agent.py'

function Get-PythonCommand {
    if (Get-Command py -ErrorAction SilentlyContinue) {
        return @('py', '-3')
    }

    if (Get-Command python -ErrorAction SilentlyContinue) {
        return @('python')
    }

    throw 'No se encontró Python en PATH. Instala Python 3.10+ o habilita el launcher `py`.'
}

function Invoke-Python {
    param(
        [Parameter(Mandatory = $true)]
        [string[]]$Arguments
    )

    if ($PythonCommand.Length -eq 2) {
        & $PythonCommand[0] $PythonCommand[1] @Arguments
        return
    }

    & $PythonCommand[0] @Arguments
}

$PythonCommand = Get-PythonCommand

Write-Host ''
Write-Host '========================================' -ForegroundColor Magenta
Write-Host '   BESSER Modeling Agent Bootstrap' -ForegroundColor Magenta
Write-Host '========================================' -ForegroundColor Magenta
Write-Host ''

if (-not (Test-Path $VenvDir)) {
    Write-Info 'Creando entorno virtual...'
    Invoke-Python -Arguments @('-m', 'venv', $VenvDir)
    Write-Success 'Entorno virtual creado.'
} else {
    Write-Info 'El entorno virtual ya existe, se reutiliza.'
}

if (-not (Test-Path $PythonExe)) {
    throw "No se encontró el intérprete esperado en $PythonExe"
}

Write-Info 'Actualizando pip...'
& $PythonExe -m pip install --upgrade pip

Write-Info 'Instalando dependencias...'
& $PythonExe -m pip install -r $Requirements

if (-not (Test-Path $ConfigFile) -and (Test-Path $ConfigExample)) {
    Write-Info 'Creando config.yaml desde config_example.yaml...'
    Copy-Item $ConfigExample $ConfigFile
    Write-Warn 'Revisa config.yaml y completa nlp.openai.api_key antes de usar el agente.'
}

if (-not (Test-Path $EnvFile) -and (Test-Path $EnvExample)) {
    Write-Info 'Creando .env desde .env.example...'
    Copy-Item $EnvExample $EnvFile
}

if (-not (Test-Path $Entrypoint)) {
    throw "No se encontró el punto de entrada en $Entrypoint"
}

Write-Host ''
Write-Success 'Configuración lista. Iniciando modeling_agent.py...'
Write-Host ''
& $PythonExe $Entrypoint
