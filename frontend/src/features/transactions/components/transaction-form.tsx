import { useEffect, useRef, useState } from "react";
import { useBlocker } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowDownRight, ArrowUpRight, Check, Plus } from "lucide-react";
import type { ParseResponse, Transaction, TransactionInput } from "@/api/contracts";
import { create, creation, transaction, update } from "@/api/resources";
import { message, RequestError } from "@/api/http";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/primitives/dialog";
import { Button } from "@/components/ui/primitives/button";
import { Input } from "@/components/ui/primitives/input";
import { Label } from "@/components/ui/primitives/label";
import { ChoiceField } from "@/components/forms/choice-field";
import { DateField } from "@/components/forms/date-field";
import { CategoryIcon } from "@/components/finance/category-icon";
import { money, requestKey } from "@/lib/format";
import { readStored, writeStored } from "@/lib/storage";
import { inputSchema, savedDraftSchema, type FormValues } from "../schemas";

type Props = {
  existing?: Transaction;
  draft?: ParseResponse;
  categories: Record<string, string[]>;
  today: string;
  onClose: () => void;
  onSaved: () => void;
};
export function TransactionForm({ existing, draft, categories, today, onClose, onSaved }: Props) {
  const opener = useRef(
    existing
      ? document.getElementById(`transaction-actions-${existing.id}`)
      : (document.activeElement as HTMLElement | null),
  );
  const stored = useRef(
    existing || draft ? undefined : readStored("transaction-draft", savedDraftSchema),
  );
  const initial: FormValues = existing
    ? {
        type: existing.type,
        amount: existing.amount,
        category: existing.category,
        date: existing.date,
        description: existing.description,
      }
    : draft
      ? { ...draft.draft, amount: String(draft.draft.amount ?? "") }
      : (stored.current?.values ?? {
          type: "expense",
          amount: "",
          category: "Other",
          date: today,
          description: "",
        });
  const [values, setValues] = useState(initial);
  const [baseline, setBaseline] = useState(JSON.stringify(initial));
  const [pending, setPending] = useState(stored.current?.pending);
  const [record, setRecord] = useState(existing);
  const [conflict, setConflict] = useState<Transaction>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const [discard, setDiscard] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const ai = !!draft || !!stored.current?.ai;
  const dirty = JSON.stringify(values) !== baseline || !!pending;
  const blocker = useBlocker(dirty && !leaving);
  const query = useQueryClient();
  useEffect(() => {
    if (!record) writeStored("transaction-draft", { values, pending, ai });
  }, [values, pending, ai, record]);
  useEffect(() => {
    const before = (event: BeforeUnloadEvent) => {
      if (dirty) event.preventDefault();
    };
    window.addEventListener("beforeunload", before);
    return () => window.removeEventListener("beforeunload", before);
  }, [dirty]);
  function close() {
    if (dirty) setDiscard(true);
    else {
      if (!record) writeStored("transaction-draft", undefined);
      onClose();
    }
  }
  function finish() {
    writeStored("transaction-draft", undefined);
    setPending(undefined);
    setLeaving(true);
    setBaseline(JSON.stringify(values));
    void query.invalidateQueries({ queryKey: ["transactions"] });
    void query.invalidateQueries({ queryKey: ["dashboard"] });
    onSaved();
  }
  function change<K extends keyof FormValues>(key: K, value: FormValues[K]) {
    setValues((current) => ({ ...current, [key]: value }));
    setError("");
  }
  async function save(overwrite?: Transaction) {
    if (lock.current) return;
    const parsed = inputSchema.safeParse(values);
    if (!parsed.success) {
      setError(parsed.error.issues[0].message);
      return;
    }
    const input = parsed.data satisfies TransactionInput;
    if (!categories[input.type]?.includes(input.category)) {
      setError("Choose a category for this transaction type.");
      return;
    }
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      const current = overwrite || record;
      if (current) {
        await update(current.id, input, current.version);
        finish();
        return;
      }
      if (pending) {
        if (Date.now() - pending.created > 7 * 86400_000) {
          setError(
            "This unresolved save is over seven days old. Review your transactions before creating another record.",
          );
          return;
        }
        const status = await creation(pending.key);
        if (status.status === "saved" && status.transaction) {
          setPending(undefined);
          if (JSON.stringify(pending.body) === JSON.stringify(input)) {
            finish();
            return;
          }
          setRecord(status.transaction);
          setConflict(status.transaction);
          setError("The earlier save succeeded. Review your current changes before updating it.");
          return;
        }
        if (status.status === "deleted") {
          setPending(undefined);
          setError(
            "The earlier transaction was saved and later deleted. Review the list before saving a new record.",
          );
          return;
        }
        if (JSON.stringify(pending.body) === JSON.stringify(input)) {
          await create(input, pending.key, pending.ai);
          finish();
          return;
        }
      }
      const attempt = { key: requestKey(), body: input, ai, created: Date.now() };
      setPending(attempt);
      writeStored("transaction-draft", { values, pending: attempt, ai });
      await create(input, attempt.key, ai);
      finish();
    } catch (failure) {
      if (failure instanceof RequestError && failure.status === 409 && record) {
        try {
          const latest = await transaction(record.id);
          if (
            latest.type === input.type &&
            money(latest.amount) === money(input.amount) &&
            latest.description === input.description &&
            latest.date === input.date &&
            latest.category === input.category
          ) {
            finish();
            return;
          }
          setConflict(latest);
        } catch (lookup) {
          setError(message(lookup));
          return;
        }
      }
      if (
        failure instanceof RequestError &&
        [400, 401, 403, 404, 410, 422].includes(failure.status)
      )
        setPending(undefined);
      setError(message(failure));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  const confirmDiscard = discard || blocker.state === "blocked";
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) close();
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
        className="transaction-dialog"
        onInteractOutside={(event) => {
          if (busy) event.preventDefault();
        }}
        onEscapeKeyDown={(event) => {
          if (busy) event.preventDefault();
        }}
      >
        <DialogTitle>
          {record ? "Edit transaction" : ai ? "Review AI transaction" : "Add transaction"}
        </DialogTitle>
        <DialogDescription>
          {ai
            ? "Review the draft before confirming. Nothing is saved until you confirm."
            : "Amounts are in USD."}
        </DialogDescription>
        {confirmDiscard ? (
          <div className="space-y-4">
            <h2>Leave without saving?</h2>
            <p>
              {pending
                ? "An earlier save is unresolved. Keep the form open to verify it and avoid duplicates."
                : "Your changes will be discarded."}
            </p>
            <Button
              variant="outline"
              onClick={() => {
                setDiscard(false);
                if (blocker.state === "blocked") blocker.reset();
              }}
            >
              Keep editing
            </Button>
            {!pending && (
              <Button
                onClick={() => {
                  writeStored("transaction-draft", undefined);
                  setLeaving(true);
                  if (blocker.state === "blocked") blocker.proceed();
                  else onClose();
                }}
              >
                Discard changes
              </Button>
            )}
          </div>
        ) : (
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              void save();
            }}
          >
            <div className="segmented" role="group" aria-label="Transaction type">
              {(["expense", "income"] as const).map((type) => (
                <Button
                  key={type}
                  type="button"
                  variant={values.type === type ? "default" : "ghost"}
                  aria-pressed={values.type === type}
                  onClick={() => {
                    setValues((value) => ({
                      ...value,
                      type,
                      category:
                        categories[type]?.[0] || (type === "expense" ? "Other" : "Other income"),
                    }));
                  }}
                >
                  {type === "expense" ? (
                    <ArrowUpRight className="text-red-500" />
                  ) : (
                    <ArrowDownRight className="text-green-600" />
                  )}
                  {type === "expense" ? "Expense" : "Income"}
                </Button>
              ))}
            </div>
            <div>
              <Label htmlFor="amount">Amount</Label>
              <div className="amount-field">
                <span>$</span>
                <Input
                  id="amount"
                  inputMode="decimal"
                  value={values.amount}
                  onChange={(event) => change("amount", event.target.value)}
                  required
                />
              </div>
            </div>
            <div className="form-two-columns">
              <div>
                <Label>Category</Label>
                <ChoiceField
                  label="Category"
                  value={values.category}
                  options={(categories[values.type] ?? []).map((category) => ({
                    value: category,
                    label: category,
                    icon: <CategoryIcon name={category} />,
                  }))}
                  onChange={(value) => change("category", value)}
                />
              </div>
              <div>
                <Label>Date</Label>
                <DateField value={values.date} onChange={(value) => change("date", value)} />
              </div>
            </div>
            <div>
              <Label htmlFor="description">Description</Label>
              <Input
                id="description"
                placeholder="What was this transaction for?"
                value={values.description}
                onChange={(event) => change("description", event.target.value)}
                required
              />
            </div>
            {ai && values.date > today && (
              <p className="muted">
                This transaction is dated in the future. Check the date before confirming.
              </p>
            )}
            {draft?.message && <p className="muted">{draft.message}</p>}
            {conflict && (
              <div className="conflict-review">
                <h3>The saved record has changed</h3>
                <div>
                  <strong>Current record:</strong>
                  <p>
                    {conflict.description} · {money(conflict.amount)} · {conflict.category} ·{" "}
                    {conflict.date}
                  </p>
                  <strong>Your draft:</strong>
                  <p>
                    {values.description} · {values.amount} · {values.category} · {values.date}
                  </p>
                </div>
                <Button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    void save(conflict);
                  }}
                >
                  Overwrite with my changes
                </Button>
              </div>
            )}
            <div className="form-error" role="status" aria-live="polite">
              {error ||
                (pending
                  ? "A save needs verification. Retrying checks its saved status first."
                  : "")}
            </div>
            <div className="form-actions">
              <Button variant="outline" type="button" onClick={close} disabled={busy}>
                Cancel
              </Button>
              <Button disabled={busy || !!conflict} type="submit">
                {record ? <Check /> : <Plus />}
                {busy
                  ? "Saving…"
                  : record
                    ? "Save changes"
                    : ai
                      ? "Confirm"
                      : pending
                        ? "Check and retry"
                        : "Add transaction"}
              </Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
