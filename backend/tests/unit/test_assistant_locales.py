from pathlib import Path

from langdetect.detector_factory import PROFILES_DIRECTORY

from app.ai.assistant_facts import (
    ENGLISH, NEW_EXPENSES, local_templates,
    normalize_language, period_clarification, period_label,
)


def test_every_detector_language_has_localized_cold_fallbacks_and_financial_labels():
    for profile in Path(PROFILES_DIRECTORY).iterdir():
        language = normalize_language(profile.name)
        templates = local_templates(language)
        if language != "en":
            for field in ("empty", "unsupported", "unavailable", "income", "expenses", "balance"):
                assert getattr(templates, field) != ENGLISH[field], (language, field)
            assert period_label("all", language) != "All time"
            assert NEW_EXPENSES[language] != "new"
            assert period_clarification(language, templates) != "Please specify the period as YYYY-MM."
        for field in ("income", "expenses", "balance"):
            value = getattr(templates, field).format(amount="$12.34")
            assert value.count("$12.34") == 1
        assert templates.period.format(period="2026-10")
        assert templates.comparison.format(
            period="2026-10", current="$12.34", compare_to="2026-09",
            previous="$10.00", difference="$2.34", percent="23.4%",
        )
