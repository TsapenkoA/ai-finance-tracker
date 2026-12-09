import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Plus, Search, SlidersHorizontal, Sparkles } from "lucide-react";
import type { ParseResponse, Transaction } from "@/api/contracts";
import { calendar, categories, parse } from "@/api/resources";
import { message } from "@/api/http";
import { Button } from "@/components/ui/primitives/button";
import { Input } from "@/components/ui/primitives/input";
import {
  Sheet,
  SheetContent,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/primitives/sheet";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/primitives/popover";
import { ChoiceField } from "@/components/forms/choice-field";
import { SummaryCards } from "@/components/finance/summary-cards";
import { Status } from "@/components/feedback/status";
import { Skeleton } from "@/components/ui/primitives/skeleton";
import { useMobile } from "@/hooks/use-mobile";
import { useTransactions } from "./hooks/use-transactions";
import { TransactionList } from "./components/transaction-list";
import { TransactionForm } from "./components/transaction-form";
import { DeleteDialog } from "./components/delete-dialog";
import { FilterPanel } from "./components/filter-panel";
import { savedDraftSchema, type Filters } from "./schemas";
import { readStored } from "@/lib/storage";

export function TransactionsPage() {
  const { filters, set, result, items, totals } = useTransactions();
  const [form, setForm] = useState<"manual" | Transaction | ParseResponse | null>(() =>
    readStored("transaction-draft", savedDraftSchema)?.pending ? "manual" : null,
  );
  const [deleting, setDeleting] = useState<Transaction>();
  const [filterOpen, setFilterOpen] = useState(false);
  const [text, setText] = useState("");
  const [parsing, setParsing] = useState(false);
  const parseLock = useRef(false);
  const [notice, setNotice] = useState("");
  const search = useRef<HTMLInputElement>(null);
  const mobile = useMobile();
  const clock = useQuery({
    queryKey: ["calendar"],
    queryFn: ({ signal }) => calendar(signal),
    staleTime: 60_000,
  });
  const categoryQuery = useQuery({
    queryKey: ["categories"],
    queryFn: ({ signal }) => categories(signal),
    staleTime: Infinity,
  });
  useEffect(() => {
    if (filters.create === "1" && !form && !parsing) {
      setForm("manual");
      set({ create: "" }, true);
    }
  }, [filters.create, form, parsing, set]);
  useEffect(() => {
    const shortcut = (event: KeyboardEvent) => {
      if (
        (event.ctrlKey || event.metaKey) &&
        event.key.toLowerCase() === "k" &&
        !document.querySelector('[role="dialog"], [role="alertdialog"]')
      ) {
        event.preventDefault();
        search.current?.focus();
      }
    };
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, []);
  useEffect(() => {
    if (
      !result.isPlaceholderData &&
      result.hasNextPage &&
      !result.isFetching &&
      (result.data?.pages.length ?? 0) < filters.pages
    )
      void result.fetchNextPage();
  }, [filters.pages, result]);
  function change(patch: Partial<Filters>) {
    set({ ...patch, pages: 1 });
  }
  async function parseText() {
    if (parseLock.current || !text.trim() || form) return;
    parseLock.current = true;
    setParsing(true);
    setNotice("");
    try {
      setForm(await parse(text.trim()));
    } catch (error) {
      setNotice(message(error));
    } finally {
      parseLock.current = false;
      setParsing(false);
    }
  }
  const panel = (
    <FilterPanel
      value={filters}
      onChange={change}
      categories={categoryQuery.data ?? {}}
      today={clock.data?.today ?? ""}
    />
  );
  const applied = !!(
    filters.q ||
    filters.type ||
    filters.category ||
    filters.date_from ||
    filters.date_to
  );
  return (
    <div className="page transactions-page">
      <header className="page-heading">
        <div>
          <h1>Transactions</h1>
          <p>View, add, edit and manage your income and expenses.</p>
        </div>
        <Button
          onClick={() => setForm("manual")}
          disabled={parsing || !!form || !clock.data}
          aria-label="Add transaction"
          id="add-transaction"
        >
          <Plus />
          <span className="add-label">Add transaction</span>
        </Button>
      </header>
      {totals ? (
        <SummaryCards
          count={totals.total}
          income={totals.total_income}
          expenses={totals.total_expenses}
        />
      ) : (
        <Skeleton className="h-24" />
      )}
      <form
        className="ai-entry"
        onSubmit={(event) => {
          event.preventDefault();
          void parseText();
        }}
      >
        <label htmlFor="ai-text">
          <Sparkles />
          Add with AI
        </label>
        <Input
          id="ai-text"
          placeholder="Bought coffee for $5"
          maxLength={500}
          value={text}
          onChange={(event) => setText(event.target.value)}
          disabled={parsing || !!form}
        />
        <Button type="submit" disabled={!text.trim() || parsing || !!form}>
          <Sparkles />
          {parsing ? "Parsing…" : "Parse"}
        </Button>
      </form>
      <div className="transaction-toolbar">
        <div className="search-field">
          <Search size={18} />
          <Input
            ref={search}
            aria-label="Search transactions"
            placeholder="Search transactions…"
            value={filters.q}
            maxLength={255}
            onChange={(event) => change({ q: event.target.value })}
          />
        </div>
        {mobile ? (
          <Button variant="outline" onClick={() => setFilterOpen(true)}>
            <SlidersHorizontal />
            Filters{applied ? " •" : ""}
          </Button>
        ) : (
          <Popover open={filterOpen} onOpenChange={setFilterOpen}>
            <PopoverTrigger asChild>
              <Button variant="outline">
                <SlidersHorizontal />
                Filters{applied ? " •" : ""}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-96" align="start">
              {panel}
            </PopoverContent>
          </Popover>
        )}
        <div className="desktop-sort">
          <ChoiceField
            label="Sort by date"
            value={filters.sort}
            options={[
              { value: "desc", label: "Newest first" },
              { value: "asc", label: "Oldest first" },
            ]}
            onChange={(sort) => change({ sort: sort as Filters["sort"] })}
          />
        </div>
      </div>
      <div className="transaction-notice" role="status" aria-live="polite">
        {notice}
      </div>
      <Status
        error={result.error || categoryQuery.error || clock.error}
        busy={result.isFetching && !!totals}
        onRetry={() => {
          void result.refetch();
          void categoryQuery.refetch();
          void clock.refetch();
        }}
      />
      {!totals ? (
        <Skeleton className="h-80" />
      ) : (
        <div
          aria-busy={result.isFetching}
          className={result.isPlaceholderData ? "stale-results" : ""}
        >
          {items.length ? (
            <TransactionList items={items} onEdit={setForm} onDelete={setDeleting} />
          ) : (
            <section className="panel empty-state">
              <h2>{applied ? "No matching transactions" : "No transactions yet"}</h2>
              <p>
                {applied
                  ? "Try adjusting your search or filters."
                  : "Add your first transaction to start tracking."}
              </p>
            </section>
          )}
          <footer className="list-footer">
            <span className="muted">
              Showing {items.length} of {totals.total} transactions
            </span>
            {result.hasNextPage && (
              <Button
                variant="outline"
                disabled={result.isFetchingNextPage}
                onClick={() => set({ pages: filters.pages + 1 })}
              >
                {result.isFetchingNextPage ? "Loading…" : "Load more"}
              </Button>
            )}
          </footer>
        </div>
      )}
      {mobile && (
        <Sheet open={filterOpen} onOpenChange={setFilterOpen}>
          <SheetContent side="bottom" className="mobile-sheet">
            <SheetTitle>Filters</SheetTitle>
            <SheetDescription>Filter and sort recorded transactions.</SheetDescription>
            {panel}
            <Button onClick={() => setFilterOpen(false)}>Show results</Button>
          </SheetContent>
        </Sheet>
      )}
      {form && clock.data && (
        <TransactionForm
          key={typeof form === "object" && "id" in form ? form.id : "new"}
          existing={typeof form === "object" && "id" in form ? form : undefined}
          draft={typeof form === "object" && "draft" in form ? form : undefined}
          categories={categoryQuery.data ?? {}}
          today={clock.data.today}
          onClose={() => setForm(null)}
          onSaved={() => {
            setForm(null);
            setNotice("Transaction saved.");
            set({ pages: 1 });
          }}
        />
      )}
      {deleting && (
        <DeleteDialog
          item={deleting}
          onClose={() => setDeleting(undefined)}
          onDeleted={() => {
            setDeleting(undefined);
            setNotice("Transaction deleted.");
            set({ pages: 1 });
          }}
        />
      )}
    </div>
  );
}
