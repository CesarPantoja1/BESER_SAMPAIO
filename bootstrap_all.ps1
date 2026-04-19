param(
    [switch]$Run
)

$ErrorActionPreference = 'Stop'

function Write-Info($Message) { Write-Host "[INFO] $Message" -ForegroundColor Cyan }
function Write-Warn($Message) { Write-Host "[WARN] $Message" -ForegroundColor Yellow }
function Write-Ok($Message) { Write-Host "[OK] $Message" -ForegroundColor Green }
function Write-Fail($Message) { Write-Host "[ERROR] $Message" -ForegroundColor Red }

$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $Root

$BesserDir = Join-Path $Root 'BESSER'
$AgentDir = Join-Path $Root 'modeling-agent'
$BesserVenv = Join-Path $BesserDir 'venv'
$AgentVenv = Join-Path $AgentDir 'venv'
$BesserReq = Join-Path $BesserDir 'requirements.txt'
$AgentReq = Join-Path $AgentDir 'requirements.txt'
$BesserStart = Join-Path $BesserDir 'start_besser.py'
$AgentEntry = Join-Path $AgentDir 'modeling_agent.py'

function Get-PythonCommand {
    if (Get-Command py -ErrorAction SilentlyContinue) {
        return @('py', '-3.12')
    }
    if (Get-Command python -ErrorAction SilentlyContinue) {
        return @('python')
    }
    throw 'No se encontró Python en PATH. Instala Python 3.10+ o habilita el launcher `py`.'
}

function Invoke-Python {
    param(
        [string[]]$Arguments
    )

    if ($PythonCommand.Count -eq 2) {
        & $PythonCommand[0] $PythonCommand[1] @Arguments
    } else {
        & $PythonCommand[0] @Arguments
    }
}

function Ensure-Venv {
    param(
        [string]$VenvPath
    )

    $PythonExe = Join-Path $VenvPath 'Scripts\python.exe'
    if (-not (Test-Path $PythonExe)) {
        Write-Info "Creando venv en $VenvPath"
        Invoke-Python -Arguments @('-m', 'venv', $VenvPath)
    }
    return $PythonExe
}

function Install-Dependencies {
    param(
        [string]$PythonExe,
        [string]$RequirementsFile
    )

    Write-Info "Actualizando pip en $RequirementsFile"
    & $PythonExe -m pip install --upgrade pip
    Write-Info "Instalando dependencias de $RequirementsFile"
    & $PythonExe -m pip install -r $RequirementsFile
}

function Copy-IfMissing {
    param(
        [string]$Source,
        [string]$Destination
    )

    if ((Test-Path $Source) -and -not (Test-Path $Destination)) {
        Copy-Item $Source $Destination
        Write-Warn "Se copió $Destination desde plantilla. Revisa su configuración antes de compartir el repo."
    }
}

$PythonCommand = Get-PythonCommand

Write-Host ''
Write-Host '========================================' -ForegroundColor Magenta
Write-Host '        BESER_SAMPAIO bootstrap' -ForegroundColor Magenta
Write-Host '========================================' -ForegroundColor Magenta
Write-Host ''

if (-not (Test-Path $BesserDir)) { throw "No existe la carpeta BESSER: $BesserDir" }
if (-not (Test-Path $AgentDir)) { throw "No existe la carpeta modeling-agent: $AgentDir" }

$BesserPython = Ensure-Venv -VenvPath $BesserVenv
$AgentPython = Ensure-Venv -VenvPath $AgentVenv

Install-Dependencies -PythonExe $BesserPython -RequirementsFile $BesserReq
Install-Dependencies -PythonExe $AgentPython -RequirementsFile $AgentReq

Copy-IfMissing -Source (Join-Path $BesserDir 'config_example.yaml') -Destination (Join-Path $BesserDir 'config.yaml')
Copy-IfMissing -Source (Join-Path $AgentDir 'config_example.yaml') -Destination (Join-Path $AgentDir 'config.yaml')
Copy-IfMissing -Source (Join-Path $BesserDir '.env.example') -Destination (Join-Path $BesserDir '.env')
Copy-IfMissing -Source (Join-Path $AgentDir '.env.example') -Destination (Join-Path $AgentDir '.env')

Write-Ok 'Instalación completada.'
Write-Host ''
Write-Host 'Para arrancar todo el entorno:' -ForegroundColor Yellow
Write-Host '  .\bootstrap_all.ps1 -Run' -ForegroundColor Yellow
Write-Host ''

if ($Run) {
    if (-not (Test-Path $BesserStart)) { throw "No existe el entrypoint de BESSER: $BesserStart" }
    if (-not (Test-Path $AgentEntry)) { throw "No existe el entrypoint del agent: $AgentEntry" }

    Start-Process powershell -ArgumentList '-NoExit','-ExecutionPolicy','Bypass','-Command',"Set-Location '$BesserDir'; & '$BesserStart'" 
    Start-Sleep -Seconds 2
    Start-Process powershell -ArgumentList '-NoExit','-ExecutionPolicy','Bypass','-Command',"Set-Location '$AgentDir'; & '$AgentEntry'"
    Write-Ok 'Servicios lanzados en ventanas separadas.'
}
