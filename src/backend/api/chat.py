"""Validated HTTP boundary for conversations."""
from typing import Annotated, Literal

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, ConfigDict, StringConstraints

from ..services.chat import ChatProviderError, ChatUnavailable

router = APIRouter(prefix="/api")
NonBlankMessage = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=4000)]
SessionId = Annotated[str, StringConstraints(pattern=r"^[a-zA-Z0-9_-]{1,128}$")]
UserRole = Literal["citizen", "delivery_driver", "urban_planner"]


class ChatRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    message: NonBlankMessage
    session_id: SessionId
    user_role: UserRole = "citizen"


class ChatResponse(BaseModel):
    reply: str
    session_id: str
    demo_data: bool = True


@router.post("/chat", response_model=ChatResponse)
def chat(body: ChatRequest, request: Request):
    try:
        service = request.app.state.get_chat_service()
        reply = service.chat(body.message, body.session_id, body.user_role)
    except ChatUnavailable as error:
        raise HTTPException(status_code=503, detail=str(error)) from None
    except ChatProviderError:
        raise HTTPException(status_code=502, detail="Chat is temporarily unavailable. Please try again.") from None
    return ChatResponse(reply=reply, session_id=body.session_id)
