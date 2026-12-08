import type { RefObject } from "react";
import { useRef } from "react";

import { errorMessage } from "../../../api/client";
import type { Transaction } from "../../../api/types";
import { Dialog } from "../../../components/ui/Dialog";
import { formatUsd } from "../../../lib/currency";

interface DeleteDialogProps {
  transaction: Transaction;
  pending: boolean;
  error: unknown;
  onConfirm: () => void;
  onCancel: () => void;
  fallbackFocus: RefObject<HTMLElement | null>;
}

export function DeleteDialog({
  transaction,
  pending,
  error,
  onConfirm,
  onCancel,
  fallbackFocus,
}: DeleteDialogProps) {
  const returnFocus = useRef<HTMLElement | null>(null);
  function cancel() {
    returnFocus.current = null;
    onCancel();
  }
  return (
    <Dialog
      title="Delete transaction?"
      canClose={!pending}
      onClose={cancel}
      fallbackFocus={fallbackFocus}
      returnFocus={returnFocus}
    >
      <p className="delete-description">
        Delete <strong>{transaction.description}</strong> (
        {formatUsd(transaction.amount)})? This cannot be undone.
      </p>
      {error != null && (
        <p role="alert" className="form-error">
          {errorMessage(error)}
        </p>
      )}
      <div className="dialog-actions">
        <button
          type="button"
          className="button button-secondary"
          disabled={pending}
          onClick={cancel}
          data-dialog-focus
        >
          Cancel
        </button>
        <button
          type="button"
          className="button button-danger"
          disabled={pending}
          onClick={() => {
            returnFocus.current = fallbackFocus.current;
            onConfirm();
          }}
        >
          {pending ? "Deleting…" : "Delete transaction"}
        </button>
      </div>
    </Dialog>
  );
}
