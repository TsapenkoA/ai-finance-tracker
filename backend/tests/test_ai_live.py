import os
from datetime import date

import pytest

from app.ai.client import GeminiClient
from app.ai.parser import parse_transaction
from app.core.config import Settings

pytestmark = pytest.mark.skipif(
    os.environ.get("RUN_GEMINI_LIVE") != "1",
    reason="Set RUN_GEMINI_LIVE=1 and configure Gemini to run paid provider checks.",
)


@pytest.mark.parametrize(
    "text, expected",
    [
        ("Bought coffee for $5", ("expense", "5.00", "Food", "Coffee", "2026-12-02")),
        (
            "Got my salary 3000 yesterday",
            ("income", "3000.00", "Salary", "Salary", "2026-12-01"),
        ),
        (
            "Uber to the airport 24.50",
            ("expense", "24.50", "Transport", "Uber to the airport", "2026-12-02"),
        ),
        (
            "Paid rent $800 on Oct 1",
            ("expense", "800.00", "Housing", "Rent", "2026-10-01"),
        ),
    ],
)
def test_reference_examples_and_repeatability(text, expected):
    client = GeminiClient(Settings())
    results = []
    for _ in range(3):
        draft = parse_transaction(text, date(2026, 12, 2), client).draft
        result = (
            draft.type,
            str(draft.amount),
            draft.category,
            draft.description,
            draft.date.isoformat(),
        )
        assert result == expected
        results.append(result)
    assert len(set(results)) == 1
