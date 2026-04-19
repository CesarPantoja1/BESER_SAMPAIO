# BESER_SAMPAIO

Este repositorio es una copia plana del proyecto completo que estás usando ahora mismo. Incluye:

- `BESSER/`: plataforma web modeling editor + backend BESSER.
- `modeling-agent/`: agente conversacional para modelado y generación.
- Scripts raíz separados para inicializar y ejecutar todo el entorno.

La idea es que cualquier persona que clone este repo vea la misma estructura y pueda levantar los componentes desde cero.

## Estructura

```text
BESER_SAMPAIO/
  BESSER/
  modeling-agent/
  start_besser.py
  run_besser (1) (1).py
  setup_besser (1) (1).py
  init_project.ps1
  run_project.ps1
  README.md
```

## Requisitos

- Windows PowerShell 5.1 o superior.
- Git.
- Python 3.10+; idealmente Python 3.12 para el stack principal de BESSER.
- Node.js + npm para el frontend.

## Flujo recomendado tras hacer pull

### 1) Inicializar el proyecto (una vez, o cuando cambien dependencias)

```powershell
Set-ExecutionPolicy -Scope Process Bypass -Force
.\init_project.ps1
```

Este script:

1. Crea los entornos virtuales si no existen.
2. Instala dependencias de `BESSER` y `modeling-agent`.
3. Copia archivos de configuración base si faltan.

### 2) Ejecutar el proyecto

```powershell
.\run_project.ps1
```

Este script levanta backend, frontend y modeling-agent usando `start_besser.py`.

## Arranque manual

Si prefieres hacerlo por separado:

```powershell
# BESSER
cd .\BESSER
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt
python .\start_besser.py

# modeling-agent
cd ..\modeling-agent
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt
python .\modeling_agent.py
```

## Endpoints y servicios

- Frontend: `http://localhost:8080`
- Backend: `http://localhost:9000/besser_api/docs`
- Agent WebSocket: `ws://localhost:8765`

## Publicación en GitHub

Cuando quieras publicar este workspace en tu repo personal, usa:

```powershell
git init
git remote add origin https://github.com/CesarPantoja1/BESER_SAMPAIO.git
git add .
git commit -m "Publish full BESSER workspace"
git push -u origin main
```

## Notas

- No subas claves reales ni archivos `.env` con secretos.
- Los entornos `venv` no se incluyen en Git.
- Este repo está pensado para que tu equipo clone una sola cosa y encuentre todo lo necesario.
- Si cambias dependencias, vuelve a ejecutar `init_project.ps1`.
