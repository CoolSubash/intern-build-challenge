"""Cursor (keyset) pagination for the ranked deal list.

Why cursor and not offset: the ranking changes when Maya edits an estimate or an assumption.
With offset ("skip 20"), a listing that moves up shifts every later item, so the next page repeats one
listing and silently skips another. A cursor remembers the *position in the order* of the last item
she saw ("after: great tier, $56,420, P004"), so the next page always continues from there.

The cursor is opaque to clients: URL-safe base64 of a small JSON object.
Order is: rating tier (high first), then the strategy's metric (high first), then id (A→Z) as tie-break.
"""

import base64
import binascii
import json
from dataclasses import dataclass

CURSOR_VERSION = 1
DEFAULT_LIMIT = 12
MAX_LIMIT = 50


class InvalidCursor(ValueError):
    pass


@dataclass(frozen=True)
class Position:
    tier: int
    metric: float | None  # None = no metric (listing has unusable data); sorts last
    id: str

    def order_key(self) -> tuple[int, float, str]:
        """Ascending sort key that reproduces the ranking order."""
        metric = float("inf") if self.metric is None else -self.metric
        return (-self.tier, metric, self.id)


def position_from(tier: int, metric: float, item_id: str) -> Position:
    finite = metric if metric not in (float("inf"), float("-inf")) else None
    return Position(tier=tier, metric=finite, id=item_id)


def encode_cursor(strategy: str, pos: Position) -> str:
    payload = {"v": CURSOR_VERSION, "s": strategy, "t": pos.tier, "m": pos.metric, "id": pos.id}
    raw = json.dumps(payload, separators=(",", ":")).encode()
    return base64.urlsafe_b64encode(raw).decode().rstrip("=")


def decode_cursor(token: str, strategy: str) -> Position:
    try:
        padded = token + "=" * (-len(token) % 4)
        payload = json.loads(base64.urlsafe_b64decode(padded.encode()))
        if payload["v"] != CURSOR_VERSION:
            raise InvalidCursor("This cursor is from an older version. Reload the list.")
        pos = Position(
            tier=int(payload["t"]), metric=None if payload["m"] is None else float(payload["m"]), id=str(payload["id"])
        )
        cursor_strategy = payload["s"]
    except InvalidCursor:
        raise
    except (binascii.Error, ValueError, KeyError, TypeError, UnicodeDecodeError) as exc:
        raise InvalidCursor("Invalid cursor. Reload the list.") from exc
    if cursor_strategy != strategy:
        # A flip cursor means "after this net profit"; it has no meaning in a list sorted by cash-on-cash.
        raise InvalidCursor("This cursor belongs to a different strategy. Reload the list.")
    return pos


def page_after(items: list, key_of, after: Position | None, limit: int) -> tuple[list, bool]:
    """Items strictly after `after` in ranking order, at most `limit`. Returns (page, has_more).
    `items` must already be sorted by ranking order; `key_of(item)` returns its Position."""
    if after is not None:
        boundary = after.order_key()
        items = [i for i in items if key_of(i).order_key() > boundary]
    return items[:limit], len(items) > limit
