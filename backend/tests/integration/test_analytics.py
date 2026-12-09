from datetime import date
from decimal import Decimal

import pytest
from sqlalchemy.orm import Session

from app.transactions.model import Transaction
from scripts.seed_reference import seed_reference


@pytest.fixture
def reference(pg_engine):
    with Session(pg_engine) as session, session.begin():
        seed_reference(session)


def add_rows(pg_engine, rows):
    with Session(pg_engine) as session, session.begin():
        for day, kind, amount, category in rows:
            session.add(
                Transaction(
                    date=date.fromisoformat(day),
                    type=kind,
                    amount=Decimal(amount),
                    category=category,
                    description="Analytics fixture",
                )
            )


def test_reference_dashboard_and_monthly(client, reference):
    response = client.get("/api/v1/dashboard", params={"month": "2026-10"})
    assert response.status_code == 200
    dashboard = response.json()
    assert {
        key: dashboard[key]
        for key in (
            "total_income",
            "total_expenses",
            "balance",
            "total_transactions",
            "expense_transactions",
        )
    } == {
        "total_income": "3000.00",
        "total_expenses": "1350.50",
        "balance": "1649.50",
        "total_transactions": 5,
        "expense_transactions": 4,
    }
    assert dashboard["categories"] == [
        {"category": "Housing", "amount": "800.00", "share_percent": "59.2"},
        {"category": "Food", "amount": "420.00", "share_percent": "31.1"},
        {"category": "Transport", "amount": "80.00", "share_percent": "5.9"},
        {"category": "Entertainment", "amount": "50.50", "share_percent": "3.7"},
    ]
    assert dashboard["balance_series"] == [
        {"date": "2026-10-01", "balance": "2200.00"},
        {"date": "2026-10-12", "balance": "1780.00"},
        {"date": "2026-10-15", "balance": "1700.00"},
        {"date": "2026-10-20", "balance": "1649.50"},
    ]
    monthly = client.get("/api/v1/analytics/monthly?month=2026-10").json()
    assert monthly == {
        "month": "2026-10",
        "total_expenses": "1350.50",
        "total_transactions": 5,
        "expense_transactions": 4,
        "categories": dashboard["categories"],
        "top_categories": dashboard["categories"][:3],
    }
    assert (
        dashboard["comparison"] == client.get("/api/v1/analytics/comparison?month=2026-10").json()
    )


def test_reference_comparison(client, reference):
    result = client.get("/api/v1/analytics/comparison?month=2026-10&compare_to=2026-09").json()
    assert {key: value for key, value in result.items() if key != "categories"} == {
        "month": "2026-10",
        "compare_to": "2026-09",
        "current": "1350.50",
        "previous": "1200.00",
        "difference": "150.50",
        "change_percent": "12.5",
    }
    categories = {item["category"]: item for item in result["categories"]}
    assert len(categories) == 9
    for category, current, previous, difference, percent in [
        ("Food", "420.00", "300.00", "120.00", "40.0"),
        ("Entertainment", "50.50", "0.00", "50.50", "new"),
        ("Transport", "80.00", "100.00", "-20.00", "-20.0"),
        ("Housing", "800.00", "800.00", "0.00", "0.0"),
        ("Education", "0.00", "0.00", "0.00", "0.0"),
    ]:
        assert categories[category] == {
            "category": category,
            "current": current,
            "previous": previous,
            "difference": difference,
            "change_percent": percent,
        }
    assert [item["category"] for item in result["categories"][:3]] == [
        "Food",
        "Entertainment",
        "Transport",
    ]


def test_all_time_has_no_comparison_and_uses_all_transactions(client, reference):
    result = client.get("/api/v1/dashboard?month=all").json()
    assert result["total_income"] == "3000.00"
    assert result["total_expenses"] == "2550.50"
    assert result["balance"] == "449.50"
    assert result["total_transactions"] == 8
    assert result["expense_transactions"] == 7
    assert result["comparison"] is None
    assert result["balance_series"][0] == {"date": "2026-09-01", "balance": "-800.00"}
    assert result["balance_series"][-1] == {"date": "2026-10-20", "balance": "449.50"}


@pytest.mark.parametrize("month", ["2026-11", "all"])
def test_empty_dashboard(client, month):
    response = client.get("/api/v1/dashboard", params={"month": month})
    assert response.status_code == 200
    result = response.json()
    for key in ("total_income", "total_expenses", "balance"):
        assert result[key] == "0.00"
    assert result["total_transactions"] == result["expense_transactions"] == 0
    assert result["categories"] == result["balance_series"] == []


def test_empty_monthly_and_comparison(client):
    monthly = client.get("/api/v1/analytics/monthly?month=2026-11").json()
    assert monthly == {
        "month": "2026-11",
        "total_expenses": "0.00",
        "total_transactions": 0,
        "expense_transactions": 0,
        "categories": [],
        "top_categories": [],
    }
    comparison = client.get("/api/v1/analytics/comparison?month=2026-11").json()
    assert comparison["change_percent"] == "0.0"
    assert comparison["difference"] == "0.00"
    assert all(item["change_percent"] == "0.0" for item in comparison["categories"])


def test_zero_base_and_disappearing_expenses(client, pg_engine):
    add_rows(pg_engine, [("2026-10-01", "expense", "0.05", "Food")])
    new = client.get("/api/v1/analytics/comparison?month=2026-10").json()
    assert new["change_percent"] == "new"
    gone = client.get("/api/v1/analytics/comparison?month=2026-11").json()
    assert gone["difference"] == "-0.05"
    assert gone["change_percent"] == "-100.0"


def test_leap_year_and_month_boundaries(client, pg_engine):
    add_rows(
        pg_engine,
        [
            ("2024-01-31", "expense", "99.00", "Food"),
            ("2024-02-01", "income", "10.00", "Salary"),
            ("2024-02-29", "expense", "20.01", "Food"),
            ("2024-03-01", "expense", "777.00", "Food"),
        ],
    )
    dashboard = client.get("/api/v1/dashboard?month=2024-02").json()
    assert dashboard["total_income"] == "10.00"
    assert dashboard["total_expenses"] == "20.01"
    assert dashboard["balance"] == "-10.01"
    assert dashboard["balance_series"] == [
        {"date": "2024-02-01", "balance": "10.00"},
        {"date": "2024-02-29", "balance": "-10.01"},
    ]
    assert dashboard["total_transactions"] == 2


def test_december_to_january_default_comparison(client, pg_engine):
    add_rows(
        pg_engine,
        [
            ("2025-12-31", "expense", "100.00", "Housing"),
            ("2026-01-01", "expense", "120.00", "Housing"),
        ],
    )
    result = client.get("/api/v1/analytics/comparison?month=2026-01").json()
    assert result["compare_to"] == "2025-12"
    assert result["difference"] == "20.00"
    assert result["change_percent"] == "20.0"


def test_exact_cents_large_totals_and_category_ties(client, pg_engine):
    add_rows(
        pg_engine,
        [
            ("2026-10-02", "income", "999999999999.99", "Salary"),
            ("2026-10-01", "income", "999999999999.99", "Salary"),
            ("2026-10-02", "expense", "0.10", "Food"),
            ("2026-10-02", "expense", "0.20", "Food"),
            ("2026-10-02", "expense", "0.30", "Housing"),
        ],
    )
    result = client.get("/api/v1/dashboard?month=2026-10").json()
    assert result["total_income"] == "1999999999999.98"
    assert result["total_expenses"] == "0.60"
    assert result["balance"] == "1999999999999.38"
    assert result["categories"] == [
        {"category": "Food", "amount": "0.30", "share_percent": "50.0"},
        {"category": "Housing", "amount": "0.30", "share_percent": "50.0"},
    ]
    assert result["balance_series"][-1]["balance"] == result["balance"]


def test_comparison_sorts_by_absolute_change_and_ignores_income(client, pg_engine):
    add_rows(
        pg_engine,
        [
            ("2026-09-01", "expense", "500.00", "Housing"),
            ("2026-10-01", "expense", "100.00", "Food"),
            ("2026-10-01", "income", "999.00", "Salary"),
        ],
    )
    result = client.get("/api/v1/analytics/comparison?month=2026-10").json()
    assert result["difference"] == "-400.00"
    assert result["change_percent"] == "-80.0"
    assert [item["category"] for item in result["categories"][:2]] == [
        "Housing",
        "Food",
    ]


def test_analytics_reflects_create_edit_and_delete(client):
    url = client.post(
        "/api/v1/transactions",
        json={
            "date": "2026-10-01",
            "type": "expense",
            "amount": "5.00",
            "description": "Coffee",
        },
    ).headers["location"]
    assert client.get("/api/v1/dashboard?month=2026-10").json()["balance"] == "-5.00"
    updated = client.patch(url, json={"type": "income", "amount": "7.50", "expected_version": 1})
    assert updated.status_code == 200
    result = client.get("/api/v1/dashboard?month=2026-10").json()
    assert result["balance"] == "7.50"
    assert result["expense_transactions"] == 0
    assert result["categories"] == []
    assert (
        client.delete(url, params={"expected_version": updated.json()["version"]}).status_code
        == 204
    )
    assert client.get("/api/v1/dashboard?month=2026-10").json()["total_transactions"] == 0


@pytest.mark.parametrize("endpoint", ["dashboard", "analytics/monthly", "analytics/comparison"])
@pytest.mark.parametrize("month", ["2026-00", "2026-13", "2026-2", "0000-01", "2026-02-01", ""])
def test_invalid_months_return_common_validation_error(client, endpoint, month):
    response = client.get(f"/api/v1/{endpoint}", params={"month": month})
    assert response.status_code == 422
    assert response.json()["code"] == "validation_error"
    assert all("month" in field["field"] for field in response.json()["fields"])


def test_rejects_all_time_for_monthly_and_invalid_comparison(client):
    assert client.get("/api/v1/analytics/monthly?month=all").status_code == 422
    assert client.get("/api/v1/analytics/comparison?month=all").status_code == 422
    response = client.get("/api/v1/analytics/comparison?month=2026-10&compare_to=2026-13")
    assert response.status_code == 422
    assert response.json()["fields"][0]["field"] == "compare_to"
    assert client.get("/api/v1/dashboard?month=all&compare_to=2026-10").status_code == 422


def test_calendar_limits_and_same_month_comparison(client, pg_engine):
    add_rows(
        pg_engine,
        [
            ("0001-01-01", "expense", "1.00", "Food"),
            ("9999-12-31", "expense", "2.00", "Food"),
        ],
    )
    oldest = client.get("/api/v1/dashboard?month=0001-01").json()
    assert oldest["total_expenses"] == "1.00"
    assert oldest["comparison"] is None
    assert client.get("/api/v1/analytics/comparison?month=0001-01").status_code == 422
    newest = client.get("/api/v1/dashboard?month=9999-12").json()
    assert newest["total_expenses"] == "2.00"
    same = client.get("/api/v1/analytics/comparison?month=9999-12&compare_to=9999-12").json()
    assert same["difference"] == "0.00"
    assert same["change_percent"] == "0.0"


def test_default_period_is_current_month(client):
    month = date.today().strftime("%Y-%m")
    for endpoint in ("dashboard", "analytics/monthly", "analytics/comparison"):
        response = client.get(f"/api/v1/{endpoint}")
        assert response.status_code == 200
        assert response.json()["month"] == month
