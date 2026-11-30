"""Build a portable Windows x64 release from the pinned Electron runtime."""
import hashlib
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
from zipfile import ZIP_DEFLATED, ZipFile

ROOT = Path(__file__).resolve().parent
ELECTRON_HASH = "6e034b748ad5ed9445bd3da4b7d0792ed49556774a541217b507c156b00dd69a"


def build(runtime: Path, destination: Path) -> None:
    with runtime.open("rb") as archive:
        if hashlib.file_digest(archive, "sha256").hexdigest() != ELECTRON_HASH:
            raise SystemExit("Electron archive SHA-256 differs from the pinned Windows runtime.")

    destination.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="poe2-build-") as temp:
        stage = Path(temp) / "PoE2-All-in-One"
        stage.mkdir()
        with ZipFile(runtime) as archive:
            archive.extractall(stage)
        (stage / "electron.exe").rename(stage / "PoE2-All-in-One.exe")
        resources = stage / "resources"
        (resources / "default_app.asar").unlink(missing_ok=True)
        desktop = resources / "app"
        desktop.mkdir()
        for filename in ("package.json", "desktop.cjs", "preload.cjs", "icon.png"):
            shutil.copy2(ROOT / filename, desktop / filename)
        go = os.environ.get("POE_GO", "go")
        env = {**os.environ, "GOOS": "windows", "GOARCH": "amd64", "CGO_ENABLED": "0"}
        subprocess.run(
            [go, "build", "-buildvcs=false", "-trimpath", "-ldflags=-s -w",
             "-o", str(resources / "overlay-core.exe"), "."],
            cwd=ROOT, env=env, check=True,
        )
        go_root = Path(subprocess.check_output([go, "env", "GOROOT"], text=True).strip())
        shutil.copy2(go_root / "LICENSE", stage / "GO-LICENSE.txt")
        for filename in ("README.md", "GUIDE-LICENSE.txt"):
            shutil.copy2(ROOT / filename, stage / filename)
        partial = destination.with_suffix(".tmp")
        try:
            with ZipFile(partial, "w", ZIP_DEFLATED, compresslevel=6) as archive:
                for path in sorted(stage.rglob("*")):
                    if path.is_file():
                        archive.write(path, path.relative_to(stage.parent))
            with ZipFile(partial) as archive:
                invalid = archive.testzip()
                if invalid:
                    raise SystemExit(f"Invalid release file: {invalid}")
            partial.replace(destination)
        finally:
            partial.unlink(missing_ok=True)
    print(destination)


if __name__ == "__main__":
    if len(sys.argv) != 3:
        raise SystemExit("Usage: python3 package-windows.py ELECTRON_ZIP OUTPUT_ZIP")
    build(Path(sys.argv[1]).resolve(), Path(sys.argv[2]).resolve())
