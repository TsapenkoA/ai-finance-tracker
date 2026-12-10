import re

from app.assistant.contracts import ToolExecution
from app.assistant.tools import money


def ukrainian(question: str) -> bool:
    text = re.sub(r'"[^"]*"|«[^»]*»|“[^”]*”', "", question.casefold())
    if re.search("[ыэёъўљњђћџјќѓѕѝ]", text):
        return False
    words = set(re.findall(r"[^\W\d_]+", text))
    if sum(bool(re.search("[a-z]", word)) for word in words) > sum(
        bool(re.search("[а-яіїєґ]", word)) for word in words
    ):
        return False
    return bool(
        re.search("[їєґ]", text)
        or words.intersection(
            {
                "який",
                "яка",
                "яке",
                "скільки",
                "витрати",
                "витрат",
                "витратила",
                "куди",
                "цього",
            }
        )
    )


def message(question: str, kind: str) -> str:
    messages = {
        "unavailable": (
            "AI is unavailable right now. Please try again.",
            "ШІ зараз недоступний. Спробуйте ще раз.",
        ),
        "unsupported": (
            "I can only analyse your recorded transactions.",
            "Я можу аналізувати лише ваші записані транзакції.",
        ),
        "unverified": (
            "Could not verify the requested period or category. Please try again.",
            "Не вдалося перевірити запитаний період або категорію. Спробуйте ще раз.",
        ),
        "invalid_response": (
            "AI returned an invalid response. Please try again.",
            "ШІ повернув некоректну відповідь. Спробуйте ще раз.",
        ),
    }
    return messages[kind][int(ukrainian(question))]


def fact_template(tools: list[ToolExecution], question: str = "") -> tuple[str, dict[str, str]]:
    values: dict[str, str] = {}

    def field(value: str) -> str:
        key = f"f{len(values)}"
        values[key] = value
        return "{" + key + "}"

    uk = ukrainian(question)
    categories = (
        {
            "Food": "Їжа",
            "Transport": "Транспорт",
            "Housing": "Житло",
            "Utilities": "Комунальні послуги",
            "Health": "Здоров’я",
            "Entertainment": "Розваги",
            "Shopping": "Покупки",
            "Education": "Освіта",
            "Other": "Інше",
        }
        if uk
        else {}
    )
    labels = (
        ("Період", "Доходи", "Витрати", "Баланс", "Немає записаних транзакцій", "Немає витрат")
        if uk
        else ("Period", "Income", "Expenses", "Balance", "No recorded transactions", "No expenses")
    )
    lines = []
    for tool in tools:
        data = tool.result
        if data is None:
            continue
        period = field(data.period)
        if data.comparison:
            item = data.comparison
            category = str(tool.arguments.get("category") or labels[2])
            category = categories.get(category, category)
            difference = money(item.difference)
            if not item.difference.startswith("-") and item.difference != "0.00":
                difference = "+" + difference
            lines.append(
                f"{category}: {field(item.compare_to)} {field(money(item.previous))} → {period} {field(money(item.current))}; Δ {field(difference)} ({field(item.change_percent + ('%' if item.change_percent != 'new' else ''))})."
            )
        elif not data.total_transactions:
            lines.append(f"{labels[0]}: {period}; {labels[4]}.")
        elif data.categories:
            lines.append(
                f"{labels[0]}: {period}; "
                + "; ".join(
                    f"{categories.get(item.category, item.category)}: {field(money(item.amount))} ({field(item.share_percent + '%')})"
                    for item in data.categories
                )
                + "."
            )
        else:
            prefix = f"{labels[5]}; " if not data.expense_transactions else ""
            lines.append(
                f"{labels[0]}: {period}; {prefix}{labels[1]}: {field(money(data.total_income))}; {labels[2]}: {field(money(data.total_expenses))}; {labels[3]}: {field(money(data.balance))}."
            )
    return "; ".join(line.rstrip(".") for line in lines) + ("." if lines else ""), values


def render_template(template: str, values: dict[str, str], translated: str = "") -> str:
    tokens = re.findall(r"\{f\d+\}", template)
    literal = re.sub(r"\{f\d+\}", "", translated)
    original_literal = re.sub(r"\{f\d+\}", "", template)
    if (
        translated
        and re.findall(r"\{f\d+\}", translated) == tokens
        and not re.search(r"[\d{}$%]", literal)
        and re.findall(r"[→←Δ↑↓+−=<>]", literal) == re.findall(r"[→←Δ↑↓+−=<>]", original_literal)
        and not re.search(r"[+−-]\s*\{f\d+\}|\{f\d+\}\s*[+−-]", translated)
        and len(literal) <= max(300, len(template) * 3)
    ):
        template = translated
    for key, value in values.items():
        template = template.replace("{" + key + "}", value)
    return template
