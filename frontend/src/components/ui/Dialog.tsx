import { useEffect, useId, useRef } from "react";
import type { PropsWithChildren, RefObject } from "react";
import { Icon } from "./Icon";

interface DialogProps extends PropsWithChildren {
  title: string;
  className?: string;
  canClose: boolean;
  onClose: () => void;
  fallbackFocus: RefObject<HTMLElement | null>;
  returnFocus?: RefObject<HTMLElement | null>;
}

export function Dialog({
  title,
  className,
  canClose,
  onClose,
  fallbackFocus,
  returnFocus,
  children,
}: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  function requestClose() {
    if (!canClose) return;
    if (
      !ref.current?.querySelector('form[data-dirty="true"]') ||
      window.confirm("Discard unsaved changes?")
    )
      onClose();
  }

  useEffect(() => {
    const dialog = ref.current!;
    const previousFocus = document.activeElement;
    dialog.showModal();
    dialog.querySelector<HTMLElement>("[data-dialog-focus]")?.focus();
    return () => {
      dialog.close();
      const target = returnFocus?.current ?? previousFocus;
      if (
        target instanceof HTMLElement &&
        target !== document.body &&
        target.isConnected &&
        !target.matches(":disabled")
      )
        target.focus();
      else fallbackFocus.current?.focus();
    };
  }, [fallbackFocus, returnFocus]);

  return (
    <dialog
      ref={ref}
      className={["dialog", className].filter(Boolean).join(" ")}
      tabIndex={-1}
      aria-labelledby={titleId}
      onKeyDown={(event) => {
        if (event.key !== "Tab") return;
        const elements = [
          ...event.currentTarget.querySelectorAll<HTMLElement>(
            "button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href], [tabindex]:not([tabindex='-1'])",
          ),
        ].filter((element) => {
          if (!element.getClientRects().length) return false;
          if (element instanceof HTMLInputElement && element.type === "radio")
            return element.checked;
          return true;
        });
        const first = elements[0];
        const last = elements.at(-1);
        if (!first) {
          event.preventDefault();
          event.currentTarget.focus();
        } else if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }}
      onCancel={(event) => {
        event.preventDefault();
        requestClose();
      }}
    >
      <div className="dialog-heading">
        <h2 id={titleId} className="dialog-title">
          {title}
        </h2>
        <button
          type="button"
          className="dialog-close"
          aria-label="Close dialog"
          disabled={!canClose}
          onClick={requestClose}
        >
          <Icon name="close" />
        </button>
      </div>
      {children}
    </dialog>
  );
}
