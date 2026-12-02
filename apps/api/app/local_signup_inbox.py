"""An ephemeral verification inbox for synthetic accounts on this workstation."""
from datetime import datetime, timezone
import os
from threading import Lock
from urllib.parse import urlsplit

from fastapi import Request

from .db import engine


LOOPBACK = {'127.0.0.1', 'localhost', '::1'}
FORWARDING_HEADERS = {
    'forwarded', 'x-forwarded-for', 'x-forwarded-host',
    'x-forwarded-proto', 'x-forwarded-port', 'x-real-ip',
}


def enabled(request: Request) -> bool:
    if (os.getenv('HOSTING_TIER') != 'local' or os.getenv('DATA_MODE') != 'DEMO'
            or engine.url.get_backend_name() != 'sqlite'
            or request.client is None or request.client.host not in LOOPBACK
            or request.url.hostname not in LOOPBACK
            or not FORWARDING_HEADERS.isdisjoint(request.headers)):
        return False
    origin = request.headers.get('origin')
    if origin is None:
        return True
    try:
        url = urlsplit(origin)
        return url.scheme in {'http', 'https'} and url.hostname in LOOPBACK
    except ValueError:
        return False


class LocalSignupInbox:
    def __init__(self):
        self._messages: dict[str, tuple[datetime, str]] = {}
        self._lock = Lock()

    def deliver(self, challenge_id: str, code: str, expires_at: datetime) -> None:
        now = datetime.now(timezone.utc)
        with self._lock:
            self._messages = {key: entry for key, entry in self._messages.items() if entry[0] > now}
            if len(self._messages) >= 32:
                del self._messages[next(iter(self._messages))]
            self._messages[challenge_id] = (expires_at, code)

    def code_for(self, challenge_id: str) -> str | None:
        with self._lock:
            message = self._messages.get(challenge_id)
            if message and message[0] > datetime.now(timezone.utc):
                return message[1]
        return None
