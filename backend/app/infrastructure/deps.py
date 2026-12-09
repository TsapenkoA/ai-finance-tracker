from fastapi import Request

from app.infrastructure.gemini import GeminiClient


def get_client(request: Request) -> GeminiClient:
    return request.app.state.gemini
