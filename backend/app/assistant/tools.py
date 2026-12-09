from decimal import Decimal

from sqlalchemy.orm import Session

from app.analytics.service import AnalyticsService
from app.assistant.contracts import (
    CategoryArgs,
    CompareArgs,
    PeriodArgs,
    ToolExecution,
    ToolResult,
    TopArgs,
)

TOOLS = {
    "get_totals": (
        PeriodArgs,
        "Recorded total income, total expenses, balance and transaction counts for a calendar month or all time.",
    ),
    "top_categories": (
        TopArgs,
        "Largest recorded expense categories with amounts and shares; at most three categories.",
    ),
    "category_spending": (
        CategoryArgs,
        "Recorded expenses for exactly one fixed expense category; never infer a custom category.",
    ),
    "compare_months": (
        CompareArgs,
        "Compare recorded expenses in two calendar months, optionally for one expense category. Income and balance comparisons are not supported.",
    ),
}


def declarations():
    return [
        {
            "name": name,
            "description": description,
            "parametersJsonSchema": model.model_json_schema(),
        }
        for name, (model, description) in TOOLS.items()
    ]


def money(value) -> str:
    value = Decimal(str(value))
    return f"{'−' if value < 0 else ''}${abs(value):,.2f}"


def serial(value):
    if isinstance(value, Decimal):
        return format(value, "f")
    if isinstance(value, dict):
        return {key: serial(item) for key, item in value.items()}
    if isinstance(value, list):
        return [serial(item) for item in value]
    return value


def execute_tool(name: str, arguments: dict, session: Session) -> ToolExecution:
    if name not in TOOLS:
        raise ValueError("Unknown financial tool")
    args = TOOLS[name][0].model_validate(arguments)
    analytics = AnalyticsService(session)
    period = args.month if isinstance(args, CompareArgs) else args.period
    totals = analytics.repository.totals(period)
    result = {"period": period, **totals, "categories": [], "comparison": None}
    formatted = [money(totals[key]) for key in ("total_income", "total_expenses", "balance")]
    if name in ("top_categories", "category_spending"):
        categories = analytics.monthly(period)["categories"]
        if isinstance(args, CategoryArgs):
            categories = [
                next(
                    (item for item in categories if item["category"] == args.category),
                    {
                        "category": args.category,
                        "amount": Decimal("0.00"),
                        "share_percent": Decimal("0.0"),
                    },
                )
            ]
        elif isinstance(args, TopArgs):
            categories = categories[: args.limit]
        result["categories"] = categories
        for item in categories:
            formatted.extend([money(item["amount"]), f"{item['share_percent']:.1f}%"])
    if isinstance(args, CompareArgs):
        comparison = analytics.comparison(args.month, args.base)
        if args.category:
            item = next(
                item for item in comparison["categories"] if item["category"] == args.category
            )
            comparison.update(
                {key: item[key] for key in ("current", "previous", "difference", "change_percent")}
            )
            comparison["categories"] = [item]
        comparison["base_transactions"] = analytics.repository.totals(comparison["compare_to"])[
            "total_transactions"
        ]
        result["comparison"] = comparison
        for item in [comparison, *comparison["categories"]]:
            formatted.extend([money(item[key]) for key in ("current", "previous", "difference")])
            if item["difference"] > 0:
                formatted.append(f"+{money(item['difference'])}")
            if item["change_percent"] != "new":
                formatted.append(f"{item['change_percent']:.1f}%")
                if item["change_percent"] > 0:
                    formatted.append(f"+{item['change_percent']:.1f}%")
    result["formatted_values"] = sorted(set(formatted))
    return ToolExecution(
        name=name, arguments=args.model_dump(), result=ToolResult.model_validate(serial(result))
    )
