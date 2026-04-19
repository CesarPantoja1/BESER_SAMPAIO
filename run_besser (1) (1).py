#!/usr/bin/env python3
"""
╔══════════════════════════════════════════════════════════════════╗
║           BESSER-PEARL  –  Script de Ejecución                  ║
║   Abre una terminal separada por cada servicio con sus logs     ║
╚══════════════════════════════════════════════════════════════════╝

Uso:
  python run_besser.py                  -> abre los 3 terminales
  python run_besser.py --only backend   -> solo el backend
  python run_besser.py --only frontend  -> solo el frontend
  python run_besser.py --only agent     -> solo el modeling agent
  python run_besser.py --no-agent       -> backend + frontend

URLs una vez arriba:
  Frontend   -> http://localhost:8080
  Backend    -> http://localhost:9000/besser_api/docs
  Agent WS   -> ws://localhost:8765
"""

import os
import sys
import time
import shutil
import signal
import platform
import argparse
import textwrap
import subprocess
import tempfile
from pathlib import Path

# ──────────────────────────────────────────────────────────────────
# Colores / UI  (solo para esta ventana de orquestación)
# ──────────────────────────────────────────────────────────────────

BOLD    = "\033[1m"
GREEN   = "\033[92m"
YELLOW  = "\033[93m"
RED     = "\033[91m"
CYAN    = "\033[96m"
BLUE    = "\033[94m"
MAGENTA = "\033[95m"
RESET   = "\033[0m"


def banner():
    print(f"""
{CYAN}{BOLD}
╔══════════════════════════════════════════════════════════════════╗
║           BESSER-PEARL  –  Script de Ejecución                  ║
║   Abre una terminal separada por cada servicio con sus logs     ║
╚══════════════════════════════════════════════════════════════════╝
{RESET}""")


def ok(msg):    print(f"{GREEN}✔  {msg}{RESET}")
def warn(msg):  print(f"{YELLOW}⚠  {msg}{RESET}")
def info(msg):  print(f"{CYAN}▶  {msg}{RESET}")
def error(msg): print(f"{RED}✖  {msg}{RESET}")
def fatal(msg):
    error(msg)
    sys.exit(1)


# ──────────────────────────────────────────────────────────────────
# Plataforma
# ──────────────────────────────────────────────────────────────────

IS_WINDOWS = platform.system() == "Windows"
IS_MAC     = platform.system() == "Darwin"
IS_LINUX   = platform.system() == "Linux"

NPM_CMD = "npm.cmd" if IS_WINDOWS else "npm"


def venv_python(venv_dir):
    if IS_WINDOWS:
        return Path(venv_dir) / "Scripts" / "python.exe"
    return Path(venv_dir) / "bin" / "python"


# ──────────────────────────────────────────────────────────────────
# Rutas
# ──────────────────────────────────────────────────────────────────

BASE_DIR     = Path(__file__).resolve().parent
BESSER_DIR   = BASE_DIR / "BESSER"
AGENT_DIR    = BASE_DIR / "modeling-agent"
FRONTEND_DIR = BESSER_DIR / "besser" / "utilities" / "web_modeling_editor" / "frontend"
BESSER_VENV  = BESSER_DIR / "venv"
AGENT_VENV   = AGENT_DIR  / "venv"


# ──────────────────────────────────────────────────────────────────
# Validaciones
# ──────────────────────────────────────────────────────────────────

def validate_installation():
    problems = []
    if not BESSER_DIR.exists():
        problems.append(f"Carpeta BESSER no encontrada: {BESSER_DIR}")
    if not AGENT_DIR.exists():
        problems.append(f"Carpeta modeling-agent no encontrada: {AGENT_DIR}")
    if not BESSER_VENV.exists():
        problems.append(f"venv de BESSER no encontrado: {BESSER_VENV}")
    if not AGENT_VENV.exists():
        problems.append(f"venv del modeling-agent no encontrado: {AGENT_VENV}")
    if not FRONTEND_DIR.exists():
        problems.append(f"Frontend no encontrado: {FRONTEND_DIR}")
    if problems:
        error("Hay problemas con la instalación:")
        for p in problems:
            print(f"  {RED}*{RESET} {p}")
        fatal("Ejecuta primero:  python setup_besser.py")


def check_env_configured():
    env_path = FRONTEND_DIR / "packages" / "webapp" / "webpack" / ".env"
    if not env_path.exists():
        warn(".env del frontend no encontrado.")
        return
    if "your_github_client_id_here" in env_path.read_text(encoding="utf-8"):
        warn(f"GITHUB_CLIENT_ID aún es placeholder. Edita: {env_path}")


def check_agent_config():
    cfg = AGENT_DIR / "config.yaml"
    if not cfg.exists():
        warn(f"config.yaml del modeling-agent no encontrado: {cfg}")


# ──────────────────────────────────────────────────────────────────
# Definición de servicios
# ──────────────────────────────────────────────────────────────────

class ServiceDef:
    """Describe un servicio: nombre, comando, directorio de trabajo."""
    def __init__(self, key, title, cmd, cwd):
        self.key   = key
        self.title = title        # título de la ventana de terminal
        self.cmd   = cmd          # lista de strings
        self.cwd   = Path(cwd)


def get_services():
    python_back  = venv_python(BESSER_VENV)
    python_agent = venv_python(AGENT_VENV)

    if not python_back.exists():
        fatal(f"Python del venv de BESSER no encontrado: {python_back}")
    if not python_agent.exists():
        fatal(f"Python del venv del agente no encontrado: {python_agent}")

    # Punto de entrada del agente
    for candidate in ["modeling_agent.py", "main.py", "agent.py", "app.py"]:
        if (AGENT_DIR / candidate).exists():
            agent_entry = candidate
            break
    else:
        py_files = list(AGENT_DIR.glob("*.py"))
        if not py_files:
            fatal(f"No se encontró ningún .py en {AGENT_DIR}")
        agent_entry = py_files[0].name
        warn(f"Punto de entrada del agente detectado: {agent_entry}")

    return {
        "backend": ServiceDef(
            key   = "backend",
            title = "BESSER | Backend (FastAPI - puerto 9000)",
            cmd   = [
                str(python_back), "-m", "uvicorn",
                "besser.utilities.web_modeling_editor.backend.backend:app",
                "--reload", "--port", "9000",
            ],
            cwd   = BESSER_DIR,
        ),
        "frontend": ServiceDef(
            key   = "frontend",
            title = "BESSER | Frontend (Node.js - puerto 8080)",
            cmd   = [NPM_CMD, "run", "dev"],
            cwd   = FRONTEND_DIR,
        ),
        "agent": ServiceDef(
            key   = "agent",
            title = "BESSER | Modeling Agent (WebSocket - puerto 8765)",
            cmd   = [str(python_agent), agent_entry],
            cwd   = AGENT_DIR,
        ),
    }


# ──────────────────────────────────────────────────────────────────
# Apertura de terminal por SO
# ──────────────────────────────────────────────────────────────────

# ── Windows ────────────────────────────────────────────────────────

def _launch_windows(svc):
    """
    Abre una nueva ventana CMD con título personalizado.
    'start' es un builtin de cmd.exe, por eso necesitamos shell=True.

    start "título" /wait cmd /k <comando>
      /k  → mantiene la ventana abierta aunque el proceso termine
    """
    # Construimos el comando interno como string para cmd.exe
    inner = " ".join(f'"{c}"' if " " in str(c) else str(c) for c in svc.cmd)

    # cd al directorio antes de ejecutar
    full_cmd = f'cd /d "{svc.cwd}" && {inner}'

    proc = subprocess.Popen(
        f'start "{svc.title}" cmd /k "{full_cmd}"',
        shell=True,
        cwd=str(svc.cwd),
    )
    return proc


# ── macOS ──────────────────────────────────────────────────────────

def _launch_macos(svc):
    """
    Usa AppleScript para abrir una nueva pestaña/ventana en Terminal.app
    con el comando indicado.
    """
    inner = " ".join(
        f"'{c}'" if " " in str(c) else str(c)
        for c in svc.cmd
    )
    full_cmd = f"cd '{svc.cwd}' && {inner}"

    # AppleScript: abre nueva ventana en Terminal con el título
    script = textwrap.dedent(f"""\
        tell application "Terminal"
            do script "printf '\\\\033]0;{svc.title}\\\\007' && {full_cmd}"
            activate
        end tell
    """)
    proc = subprocess.Popen(
        ["osascript", "-e", script],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    return proc


# ── Linux ──────────────────────────────────────────────────────────

# Terminales soportados en orden de preferencia
_LINUX_TERMINALS = [
    # (ejecutable, función que construye el comando completo)
    ("gnome-terminal", lambda title, cmd_str, cwd:
        ["gnome-terminal", f"--title={title}", "--", "bash", "-c",
         f"cd '{cwd}' && {cmd_str}; echo; echo '--- Proceso terminado. Cierra esta ventana. ---'; exec bash"]),

    ("konsole", lambda title, cmd_str, cwd:
        ["konsole", "--title", title, "-e", "bash", "-c",
         f"cd '{cwd}' && {cmd_str}; exec bash"]),

    ("xfce4-terminal", lambda title, cmd_str, cwd:
        ["xfce4-terminal", f"--title={title}", "-e",
         f"bash -c \"cd '{cwd}' && {cmd_str}; exec bash\""]),

    ("xterm", lambda title, cmd_str, cwd:
        ["xterm", "-title", title, "-e",
         f"bash -c \"cd '{cwd}' && {cmd_str}; exec bash\""]),

    ("lxterminal", lambda title, cmd_str, cwd:
        ["lxterminal", f"--title={title}", "-e",
         f"bash -c \"cd '{cwd}' && {cmd_str}; exec bash\""]),

    ("mate-terminal", lambda title, cmd_str, cwd:
        ["mate-terminal", f"--title={title}", "-e",
         f"bash -c \"cd '{cwd}' && {cmd_str}; exec bash\""]),

    ("tilix", lambda title, cmd_str, cwd:
        ["tilix", "--title", title, "-e",
         f"bash -c \"cd '{cwd}' && {cmd_str}; exec bash\""]),
]


def _find_linux_terminal():
    """Devuelve (nombre, builder_fn) del primer terminal disponible."""
    for name, builder in _LINUX_TERMINALS:
        if shutil.which(name):
            return name, builder
    return None, None


def _launch_linux(svc):
    """
    Detecta el terminal disponible y abre una nueva ventana.
    Si no hay ningún emulador gráfico, como último recurso lanza
    el proceso en background y muestra los logs en la terminal actual
    con un prefijo de color.
    """
    term_name, builder = _find_linux_terminal()

    inner = " ".join(
        f"'{c}'" if " " in str(c) else str(c)
        for c in svc.cmd
    )

    if term_name:
        cmd_list = builder(svc.title, inner, str(svc.cwd))
        proc = subprocess.Popen(
            cmd_list,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        return proc
    else:
        # Fallback: sin emulador gráfico (servidor headless, SSH, etc.)
        # Se inicia en background y se imprimen los logs en la terminal actual
        warn(
            f"No se encontró ningún emulador de terminal gráfico.\n"
            f"  Iniciando '{svc.title}' en background.\n"
            f"  Los logs aparecerán mezclados en esta terminal."
        )
        proc = subprocess.Popen(
            svc.cmd,
            cwd=str(svc.cwd),
            env=os.environ,
        )
        return proc


# ── Dispatcher ──────────────────────────────────────────────────────

def launch_in_terminal(svc):
    """Abre el servicio en una ventana de terminal apropiada para el SO."""
    info(f"Abriendo terminal para: {svc.title}")
    if IS_WINDOWS:
        proc = _launch_windows(svc)
    elif IS_MAC:
        proc = _launch_macos(svc)
    else:
        proc = _launch_linux(svc)
    ok(f"Terminal abierta para {svc.key}")
    return proc


# ──────────────────────────────────────────────────────────────────
# Argparse
# ──────────────────────────────────────────────────────────────────

def parse_args():
    parser = argparse.ArgumentParser(
        description="Abre una terminal separada por cada servicio de BESSER-PEARL",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog=textwrap.dedent("""\
            Ejemplos:
              python run_besser.py                  # abre 3 terminales
              python run_besser.py --only backend   # solo backend
              python run_besser.py --only frontend  # solo frontend
              python run_besser.py --only agent     # solo modeling agent
              python run_besser.py --no-agent       # backend + frontend
        """),
    )
    parser.add_argument(
        "--only",
        choices=["backend", "frontend", "agent"],
        default=None,
        help="Abre únicamente el terminal del servicio indicado",
    )
    parser.add_argument(
        "--no-agent",
        action="store_true",
        help="Abre backend + frontend sin el modeling agent",
    )
    return parser.parse_args()


# ──────────────────────────────────────────────────────────────────
# Main
# ──────────────────────────────────────────────────────────────────

def main():
    banner()
    args = parse_args()

    validate_installation()
    check_env_configured()
    check_agent_config()

    all_services = get_services()

    # Filtrar servicios según flags
    if args.only:
        to_launch = {args.only: all_services[args.only]}
    elif args.no_agent:
        to_launch = {k: v for k, v in all_services.items() if k != "agent"}
    else:
        to_launch = all_services

    print(f"\n{BOLD}Abriendo terminales...{RESET}\n")

    launched = []
    for svc in to_launch.values():
        try:
            proc = launch_in_terminal(svc)
            launched.append((svc, proc))
            time.sleep(0.8)   # pequeña pausa para que la ventana aparezca
        except Exception as exc:
            error(f"No se pudo abrir el terminal para '{svc.title}': {exc}")

    if not launched:
        fatal("No se pudo abrir ningún terminal.")

    # Resumen
    print(f"""
{BOLD}{GREEN}
══════════════════════════════════════════════════════════════════
   Terminales abiertas — servicios en ejecucion
══════════════════════════════════════════════════════════════════
{RESET}""")

    if "backend" in to_launch:
        print(f"  {BLUE}{BOLD}Backend {RESET} -> http://localhost:9000/besser_api")
        print(f"          -> Docs: http://localhost:9000/besser_api/docs")
    if "frontend" in to_launch:
        print(f"  {MAGENTA}{BOLD}Frontend{RESET} -> http://localhost:8080")
    if "agent" in to_launch:
        print(f"  {GREEN}{BOLD}Agent   {RESET} -> ws://localhost:8765")

    print(f"""
  {YELLOW}Cada servicio corre en su propia ventana de terminal.
  Para detener un servicio: cierra su ventana o presiona Ctrl+C en ella.
  Para detenerlos todos:   cierra las ventanas manualmente.{RESET}
""")

    # Esta ventana ya no necesita hacer nada más.
    # Los procesos hijos son independientes (cada terminal es su propio proceso).


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        print(f"\n{YELLOW}Cancelado por el usuario.{RESET}")
        sys.exit(0)
