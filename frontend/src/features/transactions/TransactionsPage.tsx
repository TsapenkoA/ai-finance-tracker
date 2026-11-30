import { useRef, useState } from "react";

import { errorMessage } from "../../api/client";
import type { Transaction, TransactionInput } from "../../api/types";
import { ErrorState } from "../../components/feedback/ErrorState";
import { Notice } from "../../components/feedback/Notice";
import { Dialog } from "../../components/ui/Dialog";
import { DeleteDialog } from "./components/DeleteDialog";
import { TransactionFilters } from "./components/TransactionFilters";
import { TransactionForm } from "./components/TransactionForm";
import { TransactionList } from "./components/TransactionList";
import {
  useCategories,
  useTransactionMutations,
  useTransactions,
} from "./hooks";
import { emptyFilters } from "./schemas";

export function TransactionsPage() {
  const [filters, setFilters] = useState({ ...emptyFilters });
  const [editor, setEditor] = useState<{ transaction?: Transaction } | null>(
    null,
  );
  const [deleting, setDeleting] = useState<Transaction | null>(null);
  const [notice, setNotice] = useState("");
  const addButton = useRef<HTMLButtonElement>(null);
  const categories = useCategories();
  const transactions = useTransactions(filters);
  const { save, remove } = useTransactionMutations();
  const items = transactions.data?.pages.flatMap((page) => page.items) ?? [];
  const filtered = Object.values(filters).some(Boolean);

  function openEditor(transaction?: Transaction) {
    setNotice("");
    save.reset();
    setEditor({ transaction });
  }

  async function saveTransaction(data: TransactionInput) {
    await save.mutateAsync({ id: editor?.transaction?.id, data });
    setEditor(null);
    setNotice(
      editor?.transaction ? "Transaction updated." : "Transaction added.",
    );
  }

  function confirmDelete() {
    if (!deleting) return;
    remove.mutate(deleting.id, {
      onSuccess: () => {
        setDeleting(null);
        setNotice("Transaction deleted.");
      },
    });
  }

  return (
    <section>
      <div className="page-heading">
        <div>
          <h1>Transactions</h1>
          <p className="page-description">
            Keep track of money coming in and going out.
          </p>
        </div>
        <button
          ref={addButton}
          type="button"
          className="button button-primary"
          disabled={!categories.data}
          onClick={() => openEditor()}
        >
          Add transaction
        </button>
      </div>
      {notice && <Notice message={notice} onDismiss={() => setNotice("")} />}
      {categories.isPending && (
        <p role="status" className="loading-state">
          Loading categories…
        </p>
      )}
      {categories.isError && (
        <ErrorState
          message={`Could not load categories. ${errorMessage(categories.error)}`}
          pending={categories.isFetching}
          onRetry={() => void categories.refetch()}
        />
      )}
      <TransactionFilters categories={categories.data} onApply={setFilters} />
      {transactions.isPending && (
        <p role="status" className="loading-state">
          Loading transactions…
        </p>
      )}
      {transactions.isError && !transactions.isFetchNextPageError && (
        <ErrorState
          message={`Could not load transactions. ${errorMessage(transactions.error)}`}
          pending={transactions.isFetching}
          onRetry={() => void transactions.refetch()}
        />
      )}
      {transactions.isSuccess && !items.length && (
        <div className="empty-state">
          <h2>
            {filtered ? "No matching transactions" : "No transactions yet"}
          </h2>
          <p>
            {filtered
              ? "Try a different type, category, or date range, or clear your filters."
              : "No transactions yet. Add your first one."}
          </p>
        </div>
      )}
      {items.length > 0 && (
        <>
          <div className="list-status" role="status">
            {items.length} loaded
            {transactions.isFetching && !transactions.isFetchingNextPage
              ? " · Updating…"
              : ""}
          </div>
          <TransactionList
            transactions={items}
            canEdit={!!categories.data}
            onEdit={openEditor}
            onDelete={(transaction) => {
              setNotice("");
              remove.reset();
              setDeleting(transaction);
            }}
          />
        </>
      )}
      {transactions.isFetchNextPageError && (
        <p role="alert" className="form-error">
          Could not load more transactions. {errorMessage(transactions.error)}
        </p>
      )}
      {transactions.hasNextPage && (
        <div className="pagination">
          <button
            type="button"
            className="button button-secondary"
            disabled={transactions.isFetching}
            onClick={() => void transactions.fetchNextPage()}
          >
            {transactions.isFetchingNextPage
              ? "Loading…"
              : transactions.isFetchNextPageError
                ? "Retry loading more"
                : "Load more"}
          </button>
        </div>
      )}
      {editor && categories.data && (
        <Dialog
          title={editor.transaction ? "Edit transaction" : "Add transaction"}
          canClose={!save.isPending}
          onClose={() => setEditor(null)}
          fallbackFocus={addButton}
        >
          <TransactionForm
            transaction={editor.transaction}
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
          onConfirm={() => void confirmDelete()}
          onCancel={() => setDeleting(null)}
          fallbackFocus={addButton}
        />
      )}
    </section>
  );
}
