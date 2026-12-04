import httpx
import pytest


def test_real_provider_transport_is_blocked_even_with_a_key():
    with (
        httpx.Client(headers={"x-goog-api-key": "not-a-real-key"}) as client,
        pytest.raises(AssertionError, match="External HTTP is disabled"),
    ):
        client.get("https://generativelanguage.googleapis.com")
