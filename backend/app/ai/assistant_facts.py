import calendar
import re
from collections import Counter
from decimal import Decimal
from string import Formatter

from app.ai.assistant_schemas import Fact, LocalizedTemplates, ModelAnswer
from app.transactions.domain import CATEGORIES, TransactionType

ENGLISH = {
    "period": "Period: {period}.",
    "expenses": "Total expenses were {amount}.",
    "income": "Total income was {amount}.",
    "balance": "The balance was {amount}.",
    "category": "{category}: {amount} ({share}% of expenses).",
    "comparison": "Expenses were {current} in {period}, compared with {previous} in {compare_to}, a change of {difference} ({percent}).",
    "empty": "I don't have any transactions for this period yet.",
    "unsupported": "I can only analyse your recorded transactions.",
    "unavailable": "AI is unavailable right now. Please try again.",
}
UKRAINIAN = {
    "period": "Період: {period}.",
    "expenses": "Загальні витрати становили {amount}.",
    "income": "Загальні доходи становили {amount}.",
    "balance": "Баланс становив {amount}.",
    "category": "{category}: {amount} ({share}% витрат).",
    "comparison": "Витрати становили {current} за {period} проти {previous} за {compare_to}, зміна — {difference} ({percent}).",
    "empty": "У мене ще немає транзакцій за цей період.",
    "unsupported": "Я можу аналізувати лише ваші записані транзакції.",
    "unavailable": "AI зараз недоступний. Спробуйте ще раз.",
}
UK_MONTHS = (
    "січень",
    "лютий",
    "березень",
    "квітень",
    "травень",
    "червень",
    "липень",
    "серпень",
    "вересень",
    "жовтень",
    "листопад",
    "грудень",
)


def fallback_language(question: str) -> str:
    return "uk" if re.search(r"[А-Яа-яІіЇїЄєҐґ]", question) else "en"


def local_templates(language: str) -> LocalizedTemplates:
    return LocalizedTemplates.model_validate(UKRAINIAN if language == "uk" else ENGLISH)


def checked_templates(
    templates: LocalizedTemplates, language: str
) -> LocalizedTemplates:
    if language in ("en", "uk"):
        return local_templates(language)
    for key, value in templates.model_dump().items():
        try:
            fields = [
                name
                for _, name, spec, conv in Formatter().parse(value)
                if name is not None
            ]
            expected = [
                name
                for _, name, _, _ in Formatter().parse(ENGLISH[key])
                if name is not None
            ]
            if (
                Counter(fields) != Counter(expected)
                or re.search(r"\d|[<>]", value)
                or not value.strip()
                or len(value) > 800
                or len(re.findall(r"[.!?](?:\s+|$)", value)) > 1
            ):
                return local_templates(language)
            if any(spec or conv for _, _, spec, conv in Formatter().parse(value)):
                return local_templates(language)
        except ValueError:
            return local_templates(language)
    return templates


def period_label(period: str, language: str) -> str:
    if period == "all":
        return "весь час" if language == "uk" else "All time"
    year, month = map(int, period.split("-"))
    if language not in ("en", "uk"):
        return period
    name = UK_MONTHS[month - 1] if language == "uk" else calendar.month_name[month]
    return f"{name} {year}"


def usd(value: Decimal) -> str:
    return f"{'−' if value < 0 else ''}${abs(value):,.2f}"


def numeric_claims(text: str) -> Counter:
    return Counter(re.findall(r"[+−-]?\$?\d[\d,]*(?:\.\d+)?%?", text))


def checked_answer(result: ModelAnswer, facts: list[Fact]) -> list[str] | None:
    by_id = {fact.id: fact for fact in facts}
    if Counter(item.fact_id for item in result.sentences) != Counter(by_id.keys()):
        return None
    categories = CATEGORIES[TransactionType.EXPENSE]
    for sentence in result.sentences:
        original = by_id[sentence.fact_id].text
        if numeric_claims(sentence.text) != numeric_claims(original):
            return None
        number_words = r"\b(?:zero|one|two|three|four|five|six|seven|eight|nine|ten|hundred|thousand|million|half|double|twice)\b|половин\w*|вдвічі|удвічі"
        if Counter(re.findall(number_words, sentence.text, re.IGNORECASE)) != Counter(
            re.findall(number_words, original, re.IGNORECASE)
        ):
            return None
        if re.search(
            r"\b(?:should|recommend\w*|invest\w*|forecast\w*|budget\w*|predict\w*)\b|порад|рекоменд|інвест|прогноз",
            sentence.text,
            re.IGNORECASE,
        ):
            return None
        metrics = {
            "income": r"income|доход",
            "expenses": r"expenses|spending|витрат",
            "balance": r"balance|баланс",
        }
        if {
            key
            for key, pattern in metrics.items()
            if re.search(pattern, sentence.text, re.IGNORECASE)
        } != {
            key
            for key, pattern in metrics.items()
            if re.search(pattern, original, re.IGNORECASE)
        }:
            return None
        money = r"[+−-]?\$\d[\d,]*\.\d{2}"
        if re.findall(money, sentence.text) != re.findall(money, original):
            return None
        months = "|".join([*calendar.month_name[1:], *UK_MONTHS])
        if re.findall(months, sentence.text) != re.findall(months, original):
            return None
        if {c for c in categories if c in sentence.text} != {
            c for c in categories if c in original
        }:
            return None
        if re.search(r"[!?]|[.]\s+\S", sentence.text) or "\n" in sentence.text:
            return None
    return [sentence.text for sentence in result.sentences]
