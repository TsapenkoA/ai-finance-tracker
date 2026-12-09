import json
import re
from datetime import UTC, date, datetime
from time import monotonic

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.assistant.contracts import ToolExecution
from app.assistant.schemas import AssistantDataUsed, AssistantRequest, AssistantResponse
from app.assistant.tools import TOOLS, declarations, execute_tool, money
from app.errors import AppError
from app.infrastructure.gemini import GeminiClient
from app.infrastructure.prompts import assistant_prompt


def numbers_match(answer: str, tools) -> bool:
    allowed = {value for tool in tools if tool.result for value in tool.result.formatted_values}
    for token in re.findall(r"[+−-]?\$[\d,]+(?:\.\d+)?|[+−-]?\d+(?:\.\d+)?%", answer):
        if token not in allowed:
            return False
    source = json.dumps([tool.model_dump() for tool in tools])
    return all(
        number in re.findall(r"\d+(?:[,.]\d+)*", source)
        for number in re.findall(r"\d+(?:[,.]\d+)*", answer)
    )


def fallback(tools) -> str:
    lines = []
    for tool in tools:
        data = tool.result
        if data is None:
            continue
        if data.comparison:
            item = data.comparison
            category = tool.arguments.get("category") or "Expenses"
            change = f"{'+' if not item.difference.startswith('-') and item.difference != '0.00' else ''}{money(item.difference)}"
            lines.append(
                f"{category}, {item.month}: {money(item.current)}; {item.compare_to}: {money(item.previous)}; Δ {change} ({item.change_percent}{'%' if item.change_percent != 'new' else ''})."
            )
        elif data.categories:
            lines.append(
                f"{data.period}: "
                + "; ".join(
                    f"{item.category}: {money(item.amount)} ({item.share_percent}%)"
                    for item in data.categories
                )
                + "."
            )
        else:
            lines.append(
                f"{data.period}: Income {money(data.total_income)}; expenses {money(data.total_expenses)}; balance {money(data.balance)}."
            )
    return " ".join(lines[:4])


def ask_assistant(
    data: AssistantRequest, today: date, client: GeminiClient, session: Session
) -> AssistantResponse:
    used = AssistantDataUsed(captured_at=datetime.now(UTC))
    contents = [{"role": "user", "parts": [{"text": data.question}]}]
    prompt = assistant_prompt(today, data.period)
    answer = ""
    deadline = monotonic() + 60
    try:
        with session.begin():
            snapshot_started = False
            for step in range(3):
                content = client.turn(
                    prompt, contents, declarations(), final=step == 2, deadline=deadline
                )
                calls = [
                    part["functionCall"]
                    for part in content.get("parts", [])
                    if isinstance(part.get("functionCall"), dict)
                ]
                if not calls:
                    answer = GeminiClient.text(content).strip()
                    break
                if step == 2 or len(calls) > 4 or len(used.tools) + len(calls) > 6:
                    raise AppError("ai_unavailable", "AI request exceeded its tool budget.")
                contents.append(content)
                responses = []
                for call in calls:
                    name = call.get("name", "unknown")
                    name = name if isinstance(name, str) else "unknown"
                    try:
                        if not isinstance(call.get("args"), dict):
                            raise TypeError("Tool arguments must be an object")
                        if name not in TOOLS:
                            raise ValueError("Unknown financial tool")
                        TOOLS[name][0].model_validate(call["args"])
                        if not snapshot_started:
                            session.connection(
                                execution_options={"isolation_level": "REPEATABLE READ"}
                            )
                            captured_at = session.scalar(select(func.statement_timestamp()))
                            if not isinstance(captured_at, datetime):
                                raise AppError(
                                    "ai_unavailable", "Could not capture the financial snapshot."
                                )
                            used.captured_at = captured_at
                            snapshot_started = True
                        execution = execute_tool(name, call["args"], session)
                        if execution.result is None:
                            raise ValueError("Missing tool result")
                        used.tools.append(execution)
                        result = execution.result.model_dump()
                    except (ValueError, TypeError, AppError):
                        result = {
                            "error": "Invalid tool or arguments. Use a valid calendar month (YYYY-MM) and one of the declared categories; ask the user to clarify if needed."
                        }
                        used.tools.append(
                            ToolExecution(
                                name=name,
                                arguments=call.get("args")
                                if isinstance(call.get("args"), dict)
                                else {},
                                error=result["error"],
                            )
                        )
                    response = {"name": name, "response": result}
                    if call.get("id"):
                        response["id"] = call["id"]
                    responses.append({"functionResponse": response})
                contents.append({"role": "user", "parts": responses})
    except AppError:
        return AssistantResponse(
            answer="AI is unavailable right now. Please try again.",
            period=data.period,
            data_used=used,
            status="ai_unavailable",
            answer_source="template",
        )
    successful = [tool.result for tool in used.tools if tool.result is not None]
    period = successful[0].period if successful else data.period
    if not successful:
        if not answer or re.search(r"\d", answer):
            answer = "I can only analyse your recorded transactions."
        return AssistantResponse(
            answer=answer,
            period=period,
            data_used=used,
            status="unsupported",
            answer_source="gemini",
        )
    valid = (
        bool(answer)
        and len(re.split(r"(?<=[.!?])\s+", answer)) <= 5
        and numbers_match(answer, used.tools)
    )
    if not valid:
        answer = fallback(used.tools)
    has_data = any(
        result.total_transactions or (result.comparison and result.comparison.base_transactions)
        for result in successful
    )
    return AssistantResponse(
        answer=answer,
        period=period,
        data_used=used,
        status="answered" if has_data else "no_data",
        answer_source="gemini" if valid else "template",
    )
