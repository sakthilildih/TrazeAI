"""Sets up TRAZEAI and runs it. Started by start.bat (Windows) and start.sh (Mac and Linux).

    start            set up, open the website, then get the AI engine ready
    start engine     also run the engine on the sample road video and show the result
    start check      set up, run all 62 tests, and stop

Everything goes into this folder (.venv, .tools, web/node_modules, models). Nothing is installed on the system.
"""
import hashlib
import os
import platform
import shutil
import socket
import subprocess
import sys
import time
import urllib.request
import webbrowser
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
WEB = ROOT / "web"
BIN = Path(sys.executable).parent
WINDOWS = os.name == "nt"
NODE = "nodejs-wheel-binaries==24.19.0"


def say(step, text):
    print(f"\n[{step}] {text}", flush=True)


def call(*command, **more):
    return subprocess.run([str(c) for c in command], check=True, **more)


def install(*packages):
    call(os.environ["UV"], "pip", "install", "--python", sys.executable, *packages)


def system():
    """What this computer is, and what the AI will run on."""
    chip = "the processor (slower, but it works)"
    if sys.platform == "darwin" and platform.machine() == "arm64":
        chip = "the Apple chip"
    else:
        try:
            names = subprocess.run(["nvidia-smi", "--query-gpu=name", "--format=csv,noheader"], capture_output=True, text=True, timeout=20)
            if names.returncode == 0 and names.stdout.strip():
                chip = "the NVIDIA card: " + names.stdout.strip().splitlines()[0]
        except (OSError, subprocess.SubprocessError):
            pass
    print(f"    {platform.system()} {platform.release()}, {platform.machine()}, {os.cpu_count()} processor cores")
    print(f"    The AI will run on {chip}")
    if shutil.disk_usage(ROOT).free < 8e9:
        print("    Careful: less than 8 GB free on this disk. The AI engine may not fit.")


def node():
    """Node.js, from a Python package, so that nobody has to install it."""
    try:
        import nodejs_wheel
    except ImportError:
        install(NODE)
        import nodejs_wheel
    home = Path(nodejs_wheel.__file__).parent
    exe = home / ("node.exe" if WINDOWS else "bin/node")
    npm = next(p for p in (home / "lib/node_modules/npm/bin/npm-cli.js", home / "node_modules/npm/bin/npm-cli.js") if p.exists())
    os.environ["PATH"] = f"{exe.parent}{os.pathsep}{os.environ['PATH']}"
    return exe, npm


def website(exe, npm):
    """The parts of the website. Only again when the list of parts has changed."""
    done = WEB / "node_modules/.trazeai"
    now = hashlib.sha256((WEB / "package-lock.json").read_bytes()).hexdigest()
    if not (done.exists() and done.read_text() == now):
        call(exe, npm, "ci", "--no-audit", "--no-fund", "--loglevel=error", cwd=WEB)
        done.write_text(now)


def free_port():
    for port in range(5173, 5200):
        with socket.socket() as s:
            if s.connect_ex(("127.0.0.1", port)) == 0:
                continue
        with socket.socket() as s:
            try:
                s.bind(("127.0.0.1", port))
                return port
            except OSError:
                continue
    sys.exit("No free port between 5173 and 5199.")


def serve(exe):
    port = free_port()
    server = subprocess.Popen([str(exe), "node_modules/vite/bin/vite.js", "--host", "127.0.0.1", "--port", str(port), "--logLevel", "error"], cwd=WEB)
    link = f"http://127.0.0.1:{port}"
    for _ in range(120):
        if server.poll() is not None:
            sys.exit("The website could not start.")
        try:
            if urllib.request.urlopen(link, timeout=2).status == 200:
                return server, link
        except OSError:
            time.sleep(0.5)
    server.terminate()
    sys.exit("The website did not answer.")


def engine():
    """PyTorch for this computer, the other packages, ffmpeg and the ready-made models."""
    done = BIN / ".trazeai-engine"
    now = hashlib.sha256((ROOT / "requirements.txt").read_bytes()).hexdigest()
    if not (done.exists() and done.read_text() == now):
        install("--torch-backend=auto", "-r", ROOT / "requirements.txt", "imageio-ffmpeg")
        done.write_text(now)
    tool = BIN / ("ffmpeg.exe" if WINDOWS else "ffmpeg")
    if not tool.exists():
        import imageio_ffmpeg
        shutil.copy(imageio_ffmpeg.get_ffmpeg_exe(), tool)
        tool.chmod(0o755)
    os.environ["PATH"] = f"{BIN}{os.pathsep}{os.environ['PATH']}"
    call(sys.executable, ROOT / "scripts/get_models.py")
    call(sys.executable, "-c", "import torch; print('    PyTorch', torch.__version__, 'on', 'NVIDIA' if torch.cuda.is_available() else 'Apple chip' if torch.backends.mps.is_available() else 'processor')")


def main(mode):
    if mode not in ("", "engine", "check"):
        sys.exit(__doc__)
    os.environ.setdefault("UV", str(ROOT / ".tools" / ("uv.exe" if WINDOWS else "uv")))
    os.environ.setdefault("PYTHONUTF8", "1")
    os.environ.setdefault("UV_LINK_MODE", "copy")
    say("1/4", "Looking at this computer")
    system()
    say("2/4", "Getting the website ready (about 1 minute the first time)")
    exe, npm = node()
    website(exe, npm)
    say("3/4", "Opening the website")
    server, link = serve(exe)
    print(f"    {link}")
    try:
        if mode != "check":
            webbrowser.open(link)
            print("    You can use it now. Try 'Test a picture'.")
        say("4/4", "Getting the AI engine ready (about 1 to 4 GB the first time, please leave this window open)")
        try:
            engine()
        except subprocess.CalledProcessError:
            if mode:
                raise
            print("    The engine could not be set up on this computer. The website still works, with the AI models in the browser.")
        if mode == "check":
            call(sys.executable, "-m", "unittest", "discover", "-s", "tests", cwd=ROOT)
            call(exe, npm, "test", "--silent", cwd=WEB)
            print("\nEverything works.")
            return
        if mode == "engine":
            print("\nChecking the sample road video. About 2 to 3 minutes on an Apple M5, longer without a graphics chip.", flush=True)
            call(sys.executable, "engine/run.py", "mandalay", cwd=ROOT)
            webbrowser.open(link + "/app/live")
        print(f"\nReady. The website is at {link}\nTo stop: close this window or press Ctrl+C.", flush=True)
        server.wait()
    finally:
        server.terminate()
        server.wait()


if __name__ == "__main__":
    try:
        main(sys.argv[1] if len(sys.argv) > 1 else "")
    except KeyboardInterrupt:
        print("\nStopped.")
    except subprocess.CalledProcessError as e:
        sys.exit(f"\nThis step did not work: {' '.join(map(str, e.cmd))[:200]}")
