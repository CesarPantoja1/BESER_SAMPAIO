$ErrorActionPreference = 'Stop'

function Write-Info($Message) { Write-Host "[INFO] $Message" -ForegroundColor Cyan }
function Write-Warn($Message) { Write-Host "[WARN] $Message" -ForegroundColor Yellow }
function Write-Ok($Message) { Write-Host "[OK] $Message" -ForegroundColor Green }

$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $Root

$BesserDir = Join-Path $Root 'BESSER'
$AgentDir = Join-Path $Root 'modeling-agent'

$BesserVenv = Join-Path $BesserDir 'venv'
$AgentVenv = Join-Path $AgentDir 'venv'

$BesserRequirements = Join-Path $BesserDir 'requirements.txt'
$AgentRequirements = Join-Path $AgentDir 'requirements.txt'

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
        [Parameter(Mandatory = $true)]
        [string[]]$Arguments
    )

    if ($PythonCommand.Count -eq 2) {
        & $PythonCommand[0] $PythonCommand[1] @Arguments
        return
    }

    & $PythonCommand[0] @Arguments
}

function Ensure-Venv {
    param(
        [Parameter(Mandatory = $true)]
        [string]$VenvPath
    )

    $PythonExe = Join-Path $VenvPath 'Scripts\python.exe'

    if (-not (Test-Path $PythonExe)) {
        Write-Info "Creando entorno virtual: $VenvPath"
        Invoke-Python -Arguments @('-m', 'venv', $VenvPath)
    } else {
        Write-Info "Entorno virtual existente: $VenvPath"
    }

    return $PythonExe
}

function Install-Dependencies {
    param(
        [Parameter(Mandatory = $true)]
        [string]$PythonExe,
        [Parameter(Mandatory = $true)]
        [string]$RequirementsFile
    )

    Write-Info "Actualizando pip para $RequirementsFile"
    & $PythonExe -m pip install --upgrade pip

    Write-Info "Instalando dependencias desde $RequirementsFile"
    & $PythonExe -m pip install -r $RequirementsFile
}

function Copy-IfMissing {
    param(
        [Parameter(Mandatory = $true)]
        [string]$Source,
        [Parameter(Mandatory = $true)]
        [string]$Destination
    )

    if ((Test-Path $Source) -and -not (Test-Path $Destination)) {
        Copy-Item $Source $Destination
        Write-Warn "Se creó $Destination desde plantilla. Revísalo antes de usar en equipo."
    }
}

Write-Host ''
Write-Host '========================================' -ForegroundColor Magenta
Write-Host '   BESER_SAMPAIO - Inicialización' -ForegroundColor Magenta
Write-Host '========================================' -ForegroundColor Magenta
Write-Host ''

if (-not (Test-Path $BesserDir)) { throw "No existe la carpeta: $BesserDir" }
if (-not (Test-Path $AgentDir)) { throw "No existe la carpeta: $AgentDir" }

$PythonCommand = Get-PythonCommand

$BesserPython = Ensure-Venv -VenvPath $BesserVenv
$AgentPython = Ensure-Venv -VenvPath $AgentVenv

Install-Dependencies -PythonExe $BesserPython -RequirementsFile $BesserRequirements
Install-Dependencies -PythonExe $AgentPython -RequirementsFile $AgentRequirements

Copy-IfMissing -Source (Join-Path $BesserDir 'config_example.yaml') -Destination (Join-Path $BesserDir 'config.yaml')
Copy-IfMissing -Source (Join-Path $AgentDir 'config_example.yaml') -Destination (Join-Path $AgentDir 'config.yaml')
Copy-IfMissing -Source (Join-Path $BesserDir '.env.example') -Destination (Join-Path $BesserDir '.env')
Copy-IfMissing -Source (Join-Path $AgentDir '.env.example') -Destination (Join-Path $AgentDir '.env')

Write-Ok 'Inicialización completada.'
Write-Host 'Siguiente paso: ejecuta .\run_project.ps1' -ForegroundColor Yellow
