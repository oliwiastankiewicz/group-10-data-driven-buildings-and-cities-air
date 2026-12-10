from backend import config


def test_local_env_files_load_from_repo_root_and_keep_process_precedence(tmp_path, monkeypatch):
    backend_dir = tmp_path / "src" / "backend"
    backend_dir.mkdir(parents=True)
    monkeypatch.setattr(config, "__file__", str(backend_dir / "config.py"))
    (backend_dir / ".env").write_text("GROQ_API_KEY=from-backend\n")
    (tmp_path / ".env").write_text("GROQ_API_KEY=from-root\n")

    monkeypatch.setenv("GROQ_API_KEY", "from-process")
    assert config.Settings.from_env().groq_api_key == "from-process"

    monkeypatch.delenv("GROQ_API_KEY")
    assert config.Settings.from_env().groq_api_key == "from-root"

    monkeypatch.delenv("GROQ_API_KEY")
    (tmp_path / ".env").unlink()
    assert config.Settings.from_env().groq_api_key == "from-backend"
    monkeypatch.delenv("GROQ_API_KEY")
