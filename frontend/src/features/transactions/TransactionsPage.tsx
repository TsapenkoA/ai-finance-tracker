import { PageHeader } from "../../components/layout/PageHeader";
import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useSessionState } from "../../lib/useSessionState";
import { QueryStatus, useOnline } from "../../components/feedback/QueryStatus";

import { errorMessage, RecoveredCreationError } from "../../api/client";
import { parseTransaction } from "../../api/ai";
import type {
  Transaction,
  TransactionFilters as Filters,
  TransactionInput,
} from "../../api/types";
import { ErrorState } from "../../components/feedback/ErrorState";
import { EmptyState } from "../../components/feedback/EmptyState";
import { LoadingState } from "../../components/feedback/LoadingState";
import { Notice } from "../../components/feedback/Notice";
import { Dialog } from "../../components/ui/Dialog";
import { Icon } from "../../components/ui/Icon";
import { DeleteDialog } from "./components/DeleteDialog";
import { TransactionFilters } from "./components/TransactionFilters";
import { TransactionForm } from "./components/TransactionForm";
import { TransactionList } from "./components/TransactionList";
import { TransactionSummary } from "./components/TransactionSummary";
import { TransactionPagination } from "./components/TransactionPagination";
import {
  useCategories,
  useTransactionMutations,
  useTransactions,
} from "./hooks";
import { emptyFilters, filterSchema } from "./schemas";

export function TransactionsPage({ active = true }: { active?: boolean }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [filters, setFilters] = useSessionState("fintrack-filters", {
    ...emptyFilters,
  });
  const [page, setPage] = useSessionState("fintrack-page", 1);
  const [limit, setLimit] = useSessionState("fintrack-limit", 50);
  const [sort, setSort] = useSessionState<"asc" | "desc">(
    "fintrack-sort",
    "desc",
  );
  const online = useOnline();
  useEffect(() => {
    if (!active || !searchParams.has("category")) return;
    const parsed = filterSchema.safeParse({
      ...emptyFilters,
      ...Object.fromEntries(searchParams),
    });
    if (parsed.success) {
      setFilters(parsed.data);
      setPage(1);
      setSearchParams(
        (params) => {
          for (const field of Object.keys(emptyFilters)) params.delete(field);
          return params;
        },
        { replace: true },
      );
    }
  }, [active, searchParams, setFilters, setPage, setSearchParams]);
  const [editor, setEditor] = useState<{
    transaction?: Transaction;
    initialValues?: TransactionInput;
  } | null>(null);
  const [deleting, setDeleting] = useState<Transaction | null>(null);
  const [aiText, setAiText] = useSessionState("fintrack-ai-text", "");
  const [aiMessage, setAiMessage] = useSessionState("fintrack-ai-message", "");
  const [aiPending, setAiPending] = useState(false);
  const aiPendingRef = useRef(false);
  const parseController = useRef<AbortController | null>(null);
  useEffect(() => () => parseController.current?.abort(), []);
  const [aiDraft, setAiDraft] = useSessionState<TransactionInput | null>(
    "fintrack-ai-draft",
    null,
  );
  const aiInput = useRef<HTMLInputElement>(null);
  const [notice, setNotice] = useState("");
  const addButton = useRef<HTMLButtonElement>(null);
  const categories = useCategories();
  useEffect(() => {
    if (active && searchParams.get("new") === "1" && categories.data) {
      setEditor({});
      setSearchParams(
        (params) => {
          params.delete("new");
          return params;
        },
        { replace: true },
      );
    }
  }, [active, categories.data, searchParams, setSearchParams]);
  useEffect(() => {
    if (!active) {
      setEditor(null);
      setDeleting(null);
    }
  }, [active]);
  const transactions = useTransactions(filters, page, limit, sort, active);
  const { save, remove, confirm } = useTransactionMutations();
  const data = transactions.data;
  const filtered = Object.values(filters).some(Boolean);
  const changeFilters = useCallback(
    (next: Filters) => {
      setFilters(next);
      setPage(1);
    },
    [setFilters, setPage],
  );

  useEffect(() => {
    if (
      data &&
      !transactions.isSearchPending &&
      !transactions.isPlaceholderData &&
      !transactions.isFetching &&
      data.page !== page
    )
      setPage(data.page);
  }, [
    data,
    transactions.isFetching,
    transactions.isPlaceholderData,
    transactions.isSearchPending,
    page,
    setPage,
  ]);

  function openEditor(transaction?: Transaction) {
    if (aiPendingRef.current) return;
    setNotice("");
    save.reset();
    setEditor({ transaction });
  }

  async function saveTransaction(input: TransactionInput) {
    try {
      await save.mutateAsync({
        id: editor?.transaction?.id,
        data: input,
        expectedUpdatedAt: editor?.transaction?.updated_at,
      });
    } catch (error) {
      if (!(error instanceof RecoveredCreationError)) throw error;
      setEditor({
        transaction: error.transaction as Transaction,
        initialValues: input,
      });
      return;
    }
    setEditor(null);
    setNotice(
      editor?.transaction ? "Transaction updated." : "Transaction added.",
    );
  }

  function confirmDelete() {
    if (!deleting) return;
    remove.mutate(
      { id: deleting.id, expectedUpdatedAt: deleting.updated_at },
      {
        onSuccess: () => {
          setDeleting(null);
          setNotice("Transaction deleted.");
        },
      },
    );
  }

  async function parseWithAI() {
    if (aiPendingRef.current || !aiText.trim()) return;
    aiPendingRef.current = true;
    setAiPending(true);
    setAiMessage("");
    setNotice("");
    confirm.reset();
    const controller = new AbortController();
    parseController.current = controller;
    try {
      const result = await parseTransaction(aiText.trim(), controller.signal);
      if (controller.signal.aborted || parseController.current !== controller)
        return;
      setAiDraft({ ...result.draft, amount: result.draft.amount ?? "" });
      setAiMessage(result.message ?? "");
    } catch (error) {
      if (!controller.signal.aborted && parseController.current === controller)
        setAiMessage(errorMessage(error));
    } finally {
      if (parseController.current === controller) {
        parseController.current = null;
        aiPendingRef.current = false;
        setAiPending(false);
      }
    }
  }

  function cancelParsing() {
    parseController.current?.abort();
    parseController.current = null;
    aiPendingRef.current = false;
    setAiPending(false);
    setAiMessage("Parsing cancelled. You can add a transaction manually.");
  }

  async function confirmWithAI(input: TransactionInput) {
    try {
      await confirm.mutateAsync(input);
    } catch (error) {
      if (!(error instanceof RecoveredCreationError)) throw error;
      setAiDraft(null);
      setAiText("");
      setAiMessage("");
      setEditor({
        transaction: error.transaction as Transaction,
        initialValues: input,
      });
      return;
    }
    setAiDraft(null);
    setAiText("");
    setAiMessage("");
    setNotice("Transaction added.");
  }

  if (!active) return null;

  return (
    <section className="transactions-page">
      <PageHeader
        title="Transactions"
        description="View, add, edit and manage your income and expenses."
      >
        <div className="page-actions">
          <button
            ref={addButton}
            aria-label="Add transaction"
            type="button"
            className="button button-primary"
            disabled={!categories.data || aiPending}
            onClick={() => openEditor()}
          >
            <Icon name="plus" />
            <span className="add-transaction-label">Add transaction</span>
          </button>
        </div>
      </PageHeader>
      {notice && <Notice message={notice} onDismiss={() => setNotice("")} />}
      <TransactionSummary data={data} />
      <QueryStatus
        updating={transactions.isFetching || transactions.isSearchPending}
        previous={
          transactions.isPlaceholderData || transactions.isSearchPending
        }
      />
      {categories.isError && (
        <ErrorState
          message={`Could not load categories. ${errorMessage(categories.error)}`}
          pending={categories.isFetching}
          onRetry={() => void categories.refetch()}
        />
      )}
      <form
        className="ai-entry"
        aria-label="Add with AI"
        onSubmit={(event) => {
          event.preventDefault();
          void parseWithAI();
        }}
      >
        <label htmlFor="ai-transaction">
          <Icon name="assistant" />
          Add with AI
        </label>
        <div className="ai-entry-controls">
          <input
            id="ai-transaction"
            ref={aiInput}
            value={aiText}
            onChange={(event) => {
              setAiText(event.target.value);
              setAiMessage("");
            }}
            placeholder="Bought coffee for $5"
            maxLength={500}
            disabled={aiPending}
            required
            aria-describedby={
              aiMessage
                ? "ai-entry-privacy ai-entry-message"
                : "ai-entry-privacy"
            }
          />
          <button
            type={aiPending ? "button" : "submit"}
            className="button button-primary"
            disabled={!aiPending && (!aiText.trim() || !categories.data)}
            aria-busy={aiPending}
            aria-label={aiPending ? "Cancel parsing" : "Parse"}
            onClick={
              aiPending
                ? (event) => {
                    event.preventDefault();
                    cancelParsing();
                  }
                : undefined
            }
          >
            <Icon
              name={aiPending ? "loader" : "assistant"}
              className={aiPending ? "spinner" : undefined}
            />
            {aiPending ? "Cancel" : "Parse"}
          </button>
        </div>
        {aiMessage && !aiDraft && (
          <p id="ai-entry-message" role="status">
            {aiMessage}
          </p>
        )}
        <p id="ai-entry-privacy" className="field-hint">
          Text is sent to Google Gemini. Review the draft before saving.
        </p>
      </form>
      <TransactionFilters
        busy={aiPending}
        categories={categories.data}
        filters={filters}
        onChange={changeFilters}
        sort={sort}
        onSort={() => {
          setSort(sort === "desc" ? "asc" : "desc");
          setPage(1);
        }}
      />
      {transactions.isPending && online && (
        <LoadingState message="Loading transactions…" />
      )}
      {transactions.isError && (
        <ErrorState
          message={`Could not load transactions. ${errorMessage(transactions.error)}`}
          pending={transactions.isFetching || transactions.isSearchPending}
          onRetry={() => void transactions.refetch()}
        />
      )}
      {data && data.items.length > 0 && (
        <TransactionList
          transactions={data.items}
          canEdit={!!categories.data && !aiPending}
          busy={aiPending}
          onEdit={openEditor}
          onDelete={(transaction) => {
            setNotice("");
            remove.reset();
            setDeleting(transaction);
          }}
        />
      )}
      {transactions.isSuccess && data && !data.items.length && (
        <EmptyState
          title={filtered ? "No matching transactions" : "No transactions yet"}
          description={
            filtered
              ? "Try a different search, type, category, or date range, or clear your filters."
              : "No transactions yet. Add your first one."
          }
        />
      )}
      {data && (
        <TransactionPagination
          data={data}
          pending={transactions.isFetching || transactions.isSearchPending}
          onPage={setPage}
          onLimit={(value) => {
            setLimit(value);
            setPage(1);
          }}
        />
      )}
      {editor && categories.data && (
        <Dialog
          title={editor.transaction ? "Edit transaction" : "Add transaction"}
          canClose={!save.isPending}
          onClose={() => setEditor(null)}
          fallbackFocus={addButton}
        >
          {editor.initialValues && (
            <p role="status">
              The earlier save succeeded. Review your changes and save them to
              the existing transaction.
            </p>
          )}
          <TransactionForm
            key={editor.transaction?.id ?? "new"}
            transaction={editor.transaction}
            initialValues={editor.initialValues}
            categories={categories.data}
            onSave={saveTransaction}
            onCancel={() => setEditor(null)}
          />
        </Dialog>
      )}
      {deleting && (
        <DeleteDialog
          transaction={deleting}
          pending={remove.isPending}
          error={remove.error}
          onConfirm={confirmDelete}
          onCancel={() => setDeleting(null)}
          fallbackFocus={addButton}
        />
      )}
      {aiDraft && categories.data && !editor && !deleting && (
        <Dialog
          title="Review AI transaction"
          canClose={!confirm.isPending}
          onClose={() => {
            setAiDraft(null);
            setAiMessage("");
          }}
          fallbackFocus={aiInput}
          returnFocus={aiInput}
        >
          {aiMessage && <p role="status">{aiMessage}</p>}
          <TransactionForm
            initialValues={aiDraft}
            confirm
            categories={categories.data}
            onSave={confirmWithAI}
            onCancel={() => {
              setAiDraft(null);
              setAiMessage("");
            }}
          />
        </Dialog>
      )}
    </section>
  );
}
