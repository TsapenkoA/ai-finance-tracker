import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { remove, transaction } from "@/api/resources";
import { message, RequestError } from "@/api/http";
import type { Transaction } from "@/api/contracts";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/primitives/dialog";
import { Button } from "@/components/ui/primitives/button";
import { money } from "@/lib/format";

export function DeleteDialog({
  item,
  onClose,
  onDeleted,
}: {
  item: Transaction;
  onClose: () => void;
  onDeleted: () => void;
}) {
  const [record, setRecord] = useState(item);
  const [changed, setChanged] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const opener = useRef(document.getElementById(`transaction-actions-${item.id}`));
  const query = useQueryClient();
  async function submit() {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      await remove(record.id, record.version);
      await Promise.all([
        query.invalidateQueries({ queryKey: ["transactions"] }),
        query.invalidateQueries({ queryKey: ["dashboard"] }),
      ]);
      onDeleted();
    } catch (failure) {
      if (failure instanceof RequestError && failure.status === 404) {
        onDeleted();
        return;
      }
      if (failure instanceof RequestError && failure.status === 409) {
        try {
          setRecord(await transaction(record.id));
          setChanged(true);
          setError(
            "The record changed. Review the current values before confirming deletion again.",
          );
        } catch (lookup) {
          setError(message(lookup));
        }
      } else setError(message(failure));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) onClose();
      }}
    >
      <DialogContent
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          requestAnimationFrame(() => {
            const target = opener.current?.isConnected
              ? opener.current
              : document.getElementById("add-transaction");
            target?.focus();
          });
        }}
      >
        <DialogTitle>Delete transaction?</DialogTitle>
        <DialogDescription>This removes the recorded transaction.</DialogDescription>
        <p>
          {record.description} · {money(record.amount)} · {record.category} · {record.date}
        </p>
        <div className="form-error" role="status">
          {error}
        </div>
        <div className="form-actions">
          <Button variant="outline" disabled={busy} onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="destructive"
            disabled={busy}
            onClick={() => {
              void submit();
            }}
          >
            {busy ? "Deleting…" : changed ? "Delete updated record" : "Delete"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
