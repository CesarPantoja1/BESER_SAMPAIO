# Modeling Agent

`modeling-agent` es el backend conversacional del BESSER Web Modeling Editor. Recibe lenguaje natural y devuelve acciones estructuradas para crear, modificar, generar o convertir modelos.

## Qué hace

- Crea y modifica modelos UML desde texto natural.
- Orquesta flujos multi-paso, por ejemplo modelar y luego generar código.
- Dispara generadores de BESSER para distintos lenguajes y salidas.
- Responde preguntas sobre UML usando RAG sobre documentación del proyecto.
- Convierte archivos cargados como PlantUML, KG, imágenes o texto en diagramas.

## Diagramas soportados

| Tipo de diagrama | Elemento único | Sistema completo | Modificación |
| --- | --- | --- | --- |
| `ClassDiagram` | Sí | Sí | Sí |
| `ObjectDiagram` | Sí | Sí | Sí |
| `StateMachineDiagram` | Sí | Sí | Sí |
| `AgentDiagram` | Sí | Sí | Sí |
| `GUINoCodeDiagram` | Sí | Sí | Sí |
| `QuantumCircuitDiagram` | Sí | Sí | Sí |

## Generadores soportados

`django`, `backend`, `web_app`, `sql`, `sqlalchemy`, `python`, `java`, `pydantic`, `jsonschema`, `smartdata`, `agent`, `qiskit`

## Estructura del repositorio

```text
modeling-agent/
  modeling_agent.py     # Punto de entrada
  src/                  # Lógica del agente, handlers, orquestación y utilidades
  tests/                # Suite de pruebas
  docs/                 # Documentación del proyecto
  setup_and_run.ps1     # Script de bootstrap y ejecución en Windows
```

## Protocolo de entrada

El agente consume payloads con `protocolVersion: "2.0"`. En modo WebSocket de BESSER, el payload suele venir serializado dentro del campo `message`.

Ejemplo:

```json
{
  "action": "user_message",
  "message": "{\"action\":\"user_message\",\"protocolVersion\":\"2.0\",\"clientMode\":\"workspace\",\"message\":\"create a User class\",\"context\":{\"activeDiagramType\":\"ClassDiagram\"}}"
}
```

Ese mensaje se normaliza a `AssistantRequest` en `src/protocol/types.py`.

## Requisitos

- Python 3.10 o superior.
- Git.
- Una API key válida para OpenAI en `config.yaml` o en el entorno.

## Instalación rápida en Windows

```powershell
git clone https://github.com/CesarPantoja1/BESSER_SDD.git
cd BESSER_SDD\modeling-agent
```

### Opción recomendada: script automático

```powershell
Set-ExecutionPolicy -Scope Process Bypass -Force
.\setup_and_run.ps1
```

El script hace esto:

1. Crea `venv` si no existe.
2. Instala las dependencias de `requirements.txt`.
3. Copia `config_example.yaml` a `config.yaml` si falta.
4. Copia `.env.example` a `.env` si falta.
5. Arranca `modeling_agent.py`.

> Antes de ejecutar por primera vez, revisa `config.yaml` y completa `nlp.openai.api_key`.

### Opción manual

```powershell
python -m venv venv
.\venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements.txt

Copy-Item config_example.yaml config.yaml -Force
Copy-Item .env.example .env -Force

python modeling_agent.py
```

## Ejecución

Una vez configurado, inicia el agente con:

```powershell
.\setup_and_run.ps1
```

Si prefieres correrlo manualmente:

```powershell
.\venv\Scripts\Activate.ps1
python modeling_agent.py
```

## Pruebas

```powershell
python -m pytest
python -m pytest tests\test_diagram_handlers.py
python -m pytest tests\test_request_planner.py
python -m pytest tests\test_protocol.py
```

## Documentación

```powershell
pip install -r docs\requirements.txt
cd docs
make.bat html
```

## Publicar en GitHub

Si quieres subir este proyecto a tu repositorio `origin`, usa estos comandos desde `modeling-agent`:

```powershell
git remote set-url origin https://github.com/CesarPantoja1/BESSER_SDD.git
git add .
git commit -m "Prepare modeling-agent for GitHub"
git push -u origin main
```

## Notas

- No subas claves reales al repositorio.
- Usa `config_example.yaml` y `.env.example` como plantillas.
- Mantén sincronizados `src/`, `tests/` y `docs/` cuando cambies comportamiento.
