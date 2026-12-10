"""Compile the backend and validate application imports without credentials."""
import compileall
from pathlib import Path


def main():
    if not compileall.compile_dir(Path(__file__).parent, quiet=1):
        raise SystemExit(1)
    from .config import Settings
    from .main import create_app

    schema = create_app(settings=Settings()).openapi()
    assert "/api/health" in schema["paths"]
    assert "/api/status" in schema["paths"]
    assert "/api/chat" in schema["paths"]
    print("Backend compilation and application import smoke check passed.")


if __name__ == "__main__":
    main()
