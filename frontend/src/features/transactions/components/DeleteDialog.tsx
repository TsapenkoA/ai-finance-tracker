import type { RefObject } from "react";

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
  return (
    <Dialog
      title="Delete transaction?"
      canClose={!pending}
      onClose={onCancel}
      fallbackFocus={fallbackFocus}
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
          onClick={onCancel}
          data-dialog-focus
        >
          Cancel
        </button>
        <button
          type="button"
          className="button button-danger"
          disabled={pending}
          onClick={onConfirm}
        >
          {pending ? "Deleting…" : "Delete transaction"}
        </button>
      </div>
    </Dialog>
  );
}
