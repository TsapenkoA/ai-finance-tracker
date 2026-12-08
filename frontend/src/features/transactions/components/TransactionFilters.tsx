import { useEffect, useRef, useState } from "react";

import type {
  Categories,
  TransactionFilters as Filters,
  TransactionType,
} from "../../../api/types";
import { Dialog } from "../../../components/ui/Dialog";
import { Select } from "../../../components/ui/Select";
import { Icon } from "../../../components/ui/Icon";
import { formatShortDate } from "../../../lib/dates";
import { today } from "../../../lib/dates";
import { monthRange, previousMonth } from "../../../lib/months";
import { emptyFilters, filterSchema } from "../schemas";

interface TransactionFiltersProps {
  busy?: boolean;
  categories?: Categories;
  filters: Filters;
  onChange: (filters: Filters) => void;
  sort: "asc" | "desc";
  onSort: () => void;
}

export function TransactionFilters({
  busy = false,
  categories,
  filters,
  onChange,
  sort,
  onSort,
}: TransactionFiltersProps) {
  const [mobile, setMobile] = useState(
    () => window.matchMedia("(max-width: 767px)").matches,
  );
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filtersButton = useRef<HTMLButtonElement>(null);
  const desktopFilters = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (mobile || !filtersOpen) return;
    function closeOutside(event: PointerEvent) {
      if (!desktopFilters.current?.contains(event.target as Node)) {
        setFiltersOpen(false);
        setRangeOpen(false);
      }
    }
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, [mobile, filtersOpen]);
  useEffect(() => {
    const media = window.matchMedia("(max-width: 767px)");
    const update = () => {
      setMobile(media.matches);
      setFiltersOpen(false);
    };
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  const [search, setSearch] = useState(filters.q);
  const [rangeOpen, setRangeOpen] = useState(false);
  const [range, setRange] = useState({
    from: filters.date_from,
    to: filters.date_to,
  });
  const [rangeError, setRangeError] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);
  const rangeRef = useRef<HTMLDivElement>(null);
  const rangeButton = useRef<HTMLButtonElement>(null);
  const endDate = useRef<HTMLInputElement>(null);
  useEffect(() => {
    setSearch(filters.q);
  }, [filters.q]);
  const options = categories
    ? filters.type
      ? categories[filters.type]
      : [...categories.expense, ...categories.income]
    : [];
  const rangeLabel =
    filters.date_from && filters.date_to
      ? `${formatShortDate(filters.date_from, false)} — ${formatShortDate(filters.date_to, false)}`
      : filters.date_from
        ? `From ${formatShortDate(filters.date_from, false)}`
        : filters.date_to
          ? `Until ${formatShortDate(filters.date_to, false)}`
          : "All dates";

  useEffect(() => {
    const shortcut = (event: KeyboardEvent) => {
      if (
        (event.ctrlKey || event.metaKey) &&
        event.key.toLowerCase() === "k" &&
        !document.querySelector("dialog[open]")
      ) {
        event.preventDefault();
        searchRef.current?.focus();
      }
    };
    const outside = (event: PointerEvent) => {
      if (
        event.target instanceof Node &&
        !rangeRef.current?.contains(event.target)
      )
        setRangeOpen(false);
    };
    document.addEventListener("keydown", shortcut);
    document.addEventListener("pointerdown", outside);
    return () => {
      document.removeEventListener("keydown", shortcut);
      document.removeEventListener("pointerdown", outside);
    };
  }, []);

  function applyRange() {
    const result = filterSchema.safeParse({
      ...filters,
      date_from: range.from,
      date_to: range.to,
    });
    if (!result.success) {
      setRangeError(result.error.issues[0].message);
      endDate.current?.focus();
      return;
    }
    onChange(result.data);
    setRangeOpen(false);
    rangeButton.current?.focus();
  }

  const sortControl = (
    <button
      type="button"
      className="date-group-sort"
      onClick={onSort}
      aria-label={`Sort by date, ${sort === "desc" ? "newest" : "oldest"} first`}
    >
      {sort === "desc" ? "Newest first" : "Oldest first"}
      <Icon
        name="down"
        className={sort === "asc" ? "sort-ascending" : undefined}
      />
    </button>
  );

  const controls = (
    <>
      <Select
        label="Type"
        icon="transactions"
        prefix="Type: "
        value={filters.type}
        options={[
          { value: "", label: "All" },
          { value: "expense", label: "Expense" },
          { value: "income", label: "Income" },
        ]}
        onChange={(value) => {
          const type = value as TransactionType | "";
          onChange({
            ...filters,
            type,
            category:
              type && categories && !categories[type].includes(filters.category)
                ? ""
                : filters.category,
          });
        }}
      />
      <Select
        label="Category"
        icon="tag"
        prefix="Category: "
        value={filters.category}
        disabled={!categories}
        options={[
          { value: "", label: "All" },
          ...options.map((category) => ({
            value: category,
            label: category,
          })),
        ]}
        onChange={(category) => onChange({ ...filters, category })}
      />
      <div
        className="date-range"
        ref={rangeRef}
        onKeyDown={(event) => {
          if (event.key === "Escape" && rangeOpen) {
            event.preventDefault();
            setRangeOpen(false);
            rangeButton.current?.focus();
          }
        }}
      >
        <button
          ref={rangeButton}
          type="button"
          className="range-trigger"
          aria-expanded={rangeOpen}
          aria-controls="date-range-fields"
          aria-label={`Date range: ${rangeLabel}`}
          title={rangeLabel}
          onClick={() => {
            setRange({ from: filters.date_from, to: filters.date_to });
            setRangeError("");
            setRangeOpen(!rangeOpen);
          }}
        >
          <Icon name="calendar" />
          <span className="range-label">
            {rangeLabel === "All dates" ? "Date range" : rangeLabel}
          </span>
          <Icon name="down" />
        </button>
        {rangeOpen && (
          <div
            id="date-range-fields"
            className="range-popover"
            role="group"
            aria-label="Date range"
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                event.stopPropagation();
                applyRange();
              }
            }}
          >
            <div className="field">
              <label htmlFor="range-from">From</label>
              <input
                id="range-from"
                type="date"
                value={range.from}
                onChange={(event) =>
                  setRange({ ...range, from: event.target.value })
                }
              />
            </div>
            <div className="field">
              <label htmlFor="range-to">To</label>
              <input
                ref={endDate}
                id="range-to"
                type="date"
                value={range.to}
                aria-invalid={!!rangeError}
                aria-describedby={rangeError ? "date-range-error" : undefined}
                onChange={(event) =>
                  setRange({ ...range, to: event.target.value })
                }
              />
            </div>
            {rangeError && (
              <p id="date-range-error" className="field-error" role="alert">
                {rangeError}
              </p>
            )}
            <button
              type="button"
              className="button button-primary"
              onClick={applyRange}
            >
              Apply dates
            </button>
          </div>
        )}
      </div>
      <button
        type="button"
        className="clear-transactions"
        data-active={Object.values(filters).some(Boolean) || !!search.trim()}
        onClick={() => {
          setSearch("");
          setRangeOpen(false);
          setRange({ from: "", to: "" });
          onChange({ ...emptyFilters });
        }}
      >
        <Icon name="close" />
        Clear filters
      </button>
    </>
  );
  const quickPeriods = (
    <div className="quick-periods" aria-label="Quick date filters">
      {[
        ["This month", today().slice(0, 7)],
        ["Last month", previousMonth(today().slice(0, 7))],
      ].map(([label, month]) => {
        const dates = monthRange(month);
        return (
          <button
            key={label}
            type="button"
            className="button button-quiet"
            aria-pressed={
              filters.date_from === dates.date_from &&
              filters.date_to === dates.date_to
            }
            onClick={() => onChange({ ...filters, ...dates })}
          >
            {label}
          </button>
        );
      })}
    </div>
  );

  return (
    <div className="transaction-filter-block">
      <form
        className="transaction-toolbar"
        aria-label="Filter transactions"
        onSubmit={(event) => {
          event.preventDefault();
          onChange({ ...filters, q: search.trim() });
        }}
      >
        <label className="transaction-search">
          <Icon name="search" />
          <span className="sr-only">Search transactions</span>
          <input
            ref={searchRef}
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              onChange({ ...filters, q: event.target.value.trim() });
            }}
            placeholder="Search transactions..."
            maxLength={255}
            aria-keyshortcuts="Control+k Meta+k"
          />
          <kbd>Ctrl + K</kbd>
        </label>
        {mobile ? (
          <button
            ref={filtersButton}
            type="button"
            className="button button-secondary mobile-filters-button"
            aria-label="Filters"
            disabled={busy}
            aria-haspopup="dialog"
            aria-expanded={filtersOpen}
            onClick={() => setFiltersOpen(true)}
          >
            <Icon name="sliders" />
            Filters
            {Object.values(filters).some(Boolean) && (
              <span
                className="filter-active-dot"
                aria-label="Filters applied"
              />
            )}
          </button>
        ) : (
          <>
            <div
              className="desktop-filters"
              ref={desktopFilters}
              onKeyDown={(event) => {
                if (event.key === "Escape" && !event.defaultPrevented) {
                  event.preventDefault();
                  setFiltersOpen(false);
                  filtersButton.current?.focus();
                }
              }}
              onBlur={(event) => {
                if (
                  event.relatedTarget &&
                  !event.currentTarget.contains(event.relatedTarget as Node)
                ) {
                  setFiltersOpen(false);
                  setRangeOpen(false);
                }
              }}
            >
              <button
                ref={filtersButton}
                type="button"
                className="button button-secondary desktop-filters-trigger"
                aria-label="Filters"
                aria-expanded={filtersOpen}
                aria-controls="desktop-filter-options"
                disabled={busy}
                onClick={() => {
                  setFiltersOpen(!filtersOpen);
                  setRangeOpen(false);
                }}
              >
                <Icon name="funnel" /> Filters <Icon name="down" />
                {Object.values(filters).some(Boolean) && (
                  <span
                    className="filter-active-dot"
                    aria-label="Filters applied"
                  />
                )}
              </button>
              {filtersOpen && (
                <div
                  id="desktop-filter-options"
                  className="desktop-filter-options"
                  role="group"
                  aria-label="Transaction filters"
                >
                  {controls}
                  {quickPeriods}
                </div>
              )}
            </div>
            {sortControl}
          </>
        )}
      </form>
      {mobile && filtersOpen && (
        <Dialog
          title="Filters"
          className="filter-sheet"
          canClose
          onClose={() => setFiltersOpen(false)}
          fallbackFocus={filtersButton}
        >
          <div className="mobile-filter-options">
            {controls}
            {sortControl}
            {quickPeriods}
          </div>
          <button
            type="button"
            className="button button-primary filter-sheet-done"
            onClick={() => setFiltersOpen(false)}
          >
            Show transactions
          </button>
        </Dialog>
      )}
    </div>
  );
}
