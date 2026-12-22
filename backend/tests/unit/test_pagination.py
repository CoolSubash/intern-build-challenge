import pytest

from app.pagination import InvalidCursor, Position, decode_cursor, encode_cursor, page_after, position_from


def test_round_trip():
    pos = Position(tier=3, metric=97380.0, id="P021")
    assert decode_cursor(encode_cursor("flip", pos), "flip") == pos


def test_missing_metric_round_trips_and_sorts_last():
    blocked = position_from(0, float("-inf"), "P099")
    assert blocked.metric is None
    assert decode_cursor(encode_cursor("rental", blocked), "rental") == blocked
    assert blocked.order_key() > Position(0, -1_000_000.0, "P001").order_key()


def test_order_is_tier_then_metric_then_id():
    items = [
        Position(2, 90_000.0, "P002"),  # ok tier, big profit
        Position(3, 31_000.0, "P003"),  # great tier, small profit: still first
        Position(3, 50_000.0, "P009"),
        Position(3, 50_000.0, "P001"),  # tie on tier+metric: id decides
    ]
    ordered = sorted(items, key=Position.order_key)
    assert [p.id for p in ordered] == ["P001", "P009", "P003", "P002"]


def test_page_after():
    items = sorted([Position(3, float(m), f"P{m:03d}") for m in range(10)], key=Position.order_key)
    first, more = page_after(items, lambda p: p, None, 4)
    assert [p.metric for p in first] == [9, 8, 7, 6] and more
    second, more = page_after(items, lambda p: p, first[-1], 4)
    assert [p.metric for p in second] == [5, 4, 3, 2] and more
    last, more = page_after(items, lambda p: p, second[-1], 4)
    assert [p.metric for p in last] == [1, 0] and not more


def test_cursor_after_a_removed_item_still_works():
    """Keyset paging only needs the position, not the item itself, so deleting it doesn't break paging."""
    items = sorted([Position(3, float(m), f"P{m}") for m in (9, 7, 5)], key=Position.order_key)
    gone = Position(3, 8.0, "P8")
    page, _ = page_after(items, lambda p: p, gone, 10)
    assert [p.id for p in page] == ["P7", "P5"]


@pytest.mark.parametrize("token", ["", "abc", "e30", "!!!!", "eyJ2IjoxfQ"])
def test_garbage_is_rejected(token):
    with pytest.raises(InvalidCursor):
        decode_cursor(token, "flip")


def test_strategy_mismatch_is_rejected():
    token = encode_cursor("flip", Position(3, 1.0, "P1"))
    with pytest.raises(InvalidCursor, match="different strategy"):
        decode_cursor(token, "rental")
