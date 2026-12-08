import calendar
import re
from decimal import Decimal
from langdetect import DetectorFactory, LangDetectException, detect

from app.ai.assistant_schemas import LocalizedTemplates
from app.ai.assistant_locales import LOCALES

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
    "ko": (
        "기간", "총수입", "총지출", "잔액",
        "이 기간에는 아직 거래 내역이 없습니다.",
        "기록된 거래만 분석할 수 있습니다.",
        "지금은 AI를 사용할 수 없습니다. 나중에 다시 시도해 주세요.",
    ),
    "ja": (
        "期間", "収入合計", "支出合計", "残高",
        "この期間の取引はまだありません。",
        "記録された取引のみ分析できます。",
        "現在AIを利用できません。もう一度お試しください。",
    ),
    "zh": (
        "期间", "总收入", "总支出", "余额",
        "该期间还没有交易记录。",
        "我只能分析已记录的交易。",
        "AI暂时不可用，请稍后重试。",
    ),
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
MESSAGES.update({language: values[:7] for language, values in LOCALES.items()})
DetectorFactory.seed = 0

ALL_TIME = {
    "ko": "전체 기간",
    "ja": "全期間",
    "zh": "全部时间",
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
    "ko": "신규",
    "ja": "新規",
    "zh": "新增",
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
ALL_TIME.update({language: values[7] for language, values in LOCALES.items()})
NEW_EXPENSES.update({language: values[8] for language, values in LOCALES.items()})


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


def period_label(period: str, language: str) -> str:
    language = normalize_language(language)
    if period == "all":
        return ALL_TIME.get(language, ALL_TIME["en"])
    year, month = map(int, period.split("-"))
    if language not in ("en", "uk"):
        return period
    name = UK_MONTHS[month - 1] if language == "uk" else calendar.month_name[month]
    return f"{name} {year}"


def period_clarification(language: str, templates: LocalizedTemplates) -> str:
    language = normalize_language(language)
    if language in LOCALES:
        return LOCALES[language][9]
    messages = {
        "en": "Please specify the period as YYYY-MM.",
        "uk": "Уточніть період у форматі YYYY-MM.",
        "de": "Bitte gib den Zeitraum im Format YYYY-MM an.",
        "fr": "Veuillez préciser la période au format YYYY-MM.",
        "es": "Indica el período en formato YYYY-MM.",
        "pl": "Podaj okres w formacie YYYY-MM.",
        "ru": "Уточните период в формате YYYY-MM.",
        "it": "Specifica il periodo nel formato YYYY-MM.",
        "pt": "Indique o período no formato YYYY-MM.",
        "ko": "기간을 YYYY-MM 형식으로 입력해 주세요.",
        "ja": "期間をYYYY-MM形式で指定してください。",
        "zh": "请使用YYYY-MM格式指定期间。",
    }
    return messages.get(
        language, templates.period.format(period="YYYY-MM")
    )


def comparison_clarification(language: str, templates: LocalizedTemplates) -> str:
    messages = {
        "en": "I can compare total expenses or one expense category between months. Income and balance comparisons are not supported.",
        "uk": "Я можу порівнювати загальні витрати або витрати однієї категорії між місяцями. Порівняння доходів і балансу поки не підтримуються.",
        "de": "Ich kann die Gesamtausgaben oder eine Ausgabenkategorie zwischen Monaten vergleichen. Vergleiche von Einnahmen und Salden werden nicht unterstützt.",
        "fr": "Je peux comparer les dépenses totales ou une catégorie entre deux mois. Les comparaisons de revenus et de soldes ne sont pas prises en charge.",
        "es": "Puedo comparar los gastos totales o una categoría entre meses. No se admiten comparaciones de ingresos ni de saldos.",
        "pl": "Mogę porównać łączne wydatki lub jedną kategorię między miesiącami. Porównania dochodów i salda nie są obsługiwane.",
        "ru": "Я могу сравнивать общие расходы или одну категорию между месяцами. Сравнение доходов и баланса пока не поддерживается.",
        "it": "Posso confrontare le spese totali o una categoria tra mesi. I confronti di entrate e saldi non sono supportati.",
        "pt": "Posso comparar as despesas totais ou uma categoria entre meses. Comparações de receitas e saldos não são suportadas.",
        "ko": "월별 총지출 또는 지출 카테고리 하나를 비교할 수 있습니다. 수입 및 잔액 비교는 지원하지 않습니다.",
        "ja": "月ごとの総支出または1つの支出カテゴリを比較できます。収入と残高の比較には対応していません。",
        "zh": "我可以比较不同月份的总支出或单个支出类别。暂不支持收入和余额比较。",
    }
    return messages.get(normalize_language(language), templates.unsupported)


def usd(value: Decimal) -> str:
    return f"{'−' if value < 0 else ''}${abs(value):,.2f}"
