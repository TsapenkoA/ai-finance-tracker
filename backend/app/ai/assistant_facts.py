import calendar
import re
from collections import Counter
from decimal import Decimal
from langdetect import DetectorFactory, LangDetectException, detect

from app.ai.assistant_schemas import Fact, LocalizedTemplates, ModelAnswer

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

MESSAGES = {
    "de": (
        "Zeitraum",
        "Einnahmen",
        "Ausgaben",
        "Saldo",
        "Ich habe noch keine Transaktionen für diesen Zeitraum.",
        "Ich kann nur deine erfassten Transaktionen analysieren.",
        "Die KI ist gerade nicht verfügbar. Bitte versuche es erneut.",
    ),
    "fr": (
        "Période",
        "Revenus",
        "Dépenses",
        "Solde",
        "Je n’ai pas encore de transactions pour cette période.",
        "Je peux uniquement analyser vos transactions enregistrées.",
        "L’IA est indisponible pour le moment. Veuillez réessayer.",
    ),
    "es": (
        "Período",
        "Ingresos",
        "Gastos",
        "Saldo",
        "Todavía no tengo transacciones para este período.",
        "Solo puedo analizar tus transacciones registradas.",
        "La IA no está disponible ahora. Inténtalo de nuevo.",
    ),
    "pl": (
        "Okres",
        "Przychody",
        "Wydatki",
        "Saldo",
        "Nie mam jeszcze transakcji za ten okres.",
        "Mogę analizować tylko zapisane transakcje.",
        "AI jest teraz niedostępne. Spróbuj ponownie.",
    ),
    "ru": (
        "Период",
        "Доходы",
        "Расходы",
        "Баланс",
        "За этот период ещё нет транзакций.",
        "Я могу анализировать только записанные транзакции.",
        "ИИ сейчас недоступен. Попробуйте ещё раз.",
    ),
    "it": (
        "Periodo",
        "Entrate",
        "Spese",
        "Saldo",
        "Non ho ancora transazioni per questo periodo.",
        "Posso analizzare solo le transazioni registrate.",
        "L’IA non è disponibile al momento. Riprova.",
    ),
    "pt": (
        "Período",
        "Receitas",
        "Despesas",
        "Saldo",
        "Ainda não tenho transações para este período.",
        "Só posso analisar as suas transações registadas.",
        "A IA está indisponível neste momento. Tente novamente.",
    ),
}
DetectorFactory.seed = 0

ALL_TIME = {
    "en": "All time",
    "uk": "весь час",
    "de": "Gesamter Zeitraum",
    "fr": "Toute la période",
    "es": "Todo el período",
    "pl": "Cały okres",
    "ru": "всё время",
    "it": "Tutto il periodo",
    "pt": "Todo o período",
}
NEW_EXPENSES = {
    "en": "new",
    "uk": "нові витрати",
    "de": "neu",
    "fr": "nouveau",
    "es": "nuevo",
    "pl": "nowe",
    "ru": "новые расходы",
    "it": "nuovo",
    "pt": "novo",
}


def normalize_language(language: str) -> str:
    return language.strip().lower().replace("_", "-").split("-")[0]


def fallback_language(question: str) -> str:
    if re.search(r"[ІіЇїЄєҐґ]", question):
        return "uk"
    try:
        return detect(question)
    except LangDetectException:
        return "en"


def local_templates(language: str) -> LocalizedTemplates:
    language = normalize_language(language)
    if language in MESSAGES:
        period, income, expenses, balance, empty, unsupported, unavailable = MESSAGES[
            language
        ]
        return LocalizedTemplates(
            period=f"{period}: {{period}}.",
            income=f"{income}: {{amount}}.",
            expenses=f"{expenses}: {{amount}}.",
            balance=f"{balance}: {{amount}}.",
            category="{category}: {amount} ({share}%).",
            comparison=f"{expenses}: {{period}}: {{current}}; {{compare_to}}: {{previous}}; Δ: {{difference}} ({{percent}}).",
            empty=empty,
            unsupported=unsupported,
            unavailable=unavailable,
        )
    return LocalizedTemplates.model_validate(UKRAINIAN if language == "uk" else ENGLISH)


def checked_templates(
    templates: LocalizedTemplates, language: str
) -> LocalizedTemplates:
    return local_templates(language)


def period_label(period: str, language: str) -> str:
    language = normalize_language(language)
    if period == "all":
        return ALL_TIME.get(language, ALL_TIME["en"])
    year, month = map(int, period.split("-"))
    if language not in ("en", "uk"):
        return period
    name = UK_MONTHS[month - 1] if language == "uk" else calendar.month_name[month]
    return f"{name} {year}"


def usd(value: Decimal) -> str:
    return f"{'−' if value < 0 else ''}${abs(value):,.2f}"


def checked_answer(result: ModelAnswer, facts: list[Fact]) -> list[str] | None:
    by_id = {fact.id: fact for fact in facts}
    if Counter(item.fact_id for item in result.sentences) != Counter(by_id.keys()):
        return None
    for sentence in result.sentences:
        if sentence.text.strip() != by_id[sentence.fact_id].text.strip():
            return None
    return [by_id[sentence.fact_id].text for sentence in result.sentences]
