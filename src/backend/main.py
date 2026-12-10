"""FastAPI composition root. Start with uvicorn backend.main:app --app-dir src."""
from threading import Lock
from contextlib import asynccontextmanager

from fastapi import FastAPI

from .api.chat import router as chat_router
from .api.analysis import router as analysis_router
from .api.form import router as form_router
from .services.analysis import AnalysisService
from .clients.groq import create_client
from .config import Settings
from .services.chat import ShadePathChatbot


def create_app(*, chat_client=None, settings: Settings | None = None, analysis_dataset=None):
    config = settings or Settings.from_env()
    service = None
    client = chat_client
    service_lock = Lock()

    def get_chat_service():
        nonlocal service, client
        with service_lock:
            if service is None:
                if client is None:
                    client = create_client(config)
                service = ShadePathChatbot(client, config.model, config.timezone)
            return service

    @asynccontextmanager
    async def lifespan(app):
        yield
        if client is not None and hasattr(client, "close"):
            client.close()

    app = FastAPI(title="Open City API", lifespan=lifespan)
    app.state.analysis = AnalysisService(analysis_dataset)
    app.state.get_chat_service = get_chat_service
    app.include_router(chat_router)
    app.include_router(analysis_router)
    app.include_router(form_router)

    @app.get("/api/health")
    @app.get("/api/status")
    def health():
        return {"status": "ok"}

    return app


app = create_app()
