from collections import defaultdict, deque
from threading import Lock
from time import monotonic

from fastapi import Request

from app.errors import AppError


class AiRateLimit:
    def __init__(self, limit: int):
        self.limit = limit
        self.requests = defaultdict(deque)
        self.lock = Lock()

    def check(self, client: str) -> None:
        now = monotonic()
        with self.lock:
            for key in list(self.requests):
                queue = self.requests[key]
                while queue and queue[0] <= now - 60:
                    queue.popleft()
                if not queue:
                    del self.requests[key]
            queue = self.requests[client]
            if len(queue) >= self.limit:
                raise AppError(
                    "rate_limited", "Too many AI requests. Please try again in a minute."
                )
            queue.append(now)


def ai_limit(request: Request) -> None:
    request.app.state.ai_limit.check(request.client.host if request.client else "local")
