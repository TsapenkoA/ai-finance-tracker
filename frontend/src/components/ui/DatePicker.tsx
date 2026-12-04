import { forwardRef, useEffect, useId, useRef, useState } from "react";
import type { AriaAttributes } from "react";
import { formatShortDate } from "../../lib/dates";
import { Icon } from "./Icon";

interface DatePickerProps extends AriaAttributes {
  id: string;
  value: string;
  disabled?: boolean;
  onChange: (value: string) => void;
  onBlur: () => void;
}

export const DatePicker = forwardRef<HTMLButtonElement, DatePickerProps>(
  function DatePicker(
    { value, disabled, onChange, onBlur, ...attributes },
    ref,
  ) {
    const [open, setOpen] = useState(false);
    const [draft, setDraft] = useState(value);
    const root = useRef<HTMLDivElement>(null);
    const input = useRef<HTMLInputElement>(null);
    const id = useId();
    useEffect(() => {
      function outside(event: PointerEvent) {
        if (
          event.target instanceof Node &&
          !root.current?.contains(event.target)
        )
          setOpen(false);
      }
      document.addEventListener("pointerdown", outside);
      return () => document.removeEventListener("pointerdown", outside);
    }, []);
    useEffect(() => {
      if (open) input.current?.focus();
    }, [open]);
    function close() {
      setOpen(false);
      root.current?.querySelector("button")?.focus();
    }
    return (
      <div
        className="date-picker"
        ref={root}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) {
            setOpen(false);
            onBlur();
          }
        }}
        onKeyDown={(event) => {
          if (open && event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            close();
          }
        }}
      >
        <button
          {...attributes}
          ref={ref}
          type="button"
          className="date-picker-trigger"
          disabled={disabled}
          aria-label={`Date: ${value ? formatShortDate(value) : "Choose date"}`}
          aria-expanded={open}
          aria-controls={open ? id : undefined}
          onClick={() => {
            setDraft(value);
            setOpen(!open);
          }}
        >
          <Icon name="calendar" />
          <span>{value ? formatShortDate(value) : "Choose date"}</span>
          <Icon name="down" />
        </button>
        {open && (
          <div
            id={id}
            role="group"
            aria-label="Date picker"
            className="date-picker-popover"
          >
            <input
              ref={input}
              aria-label="Choose date"
              type="date"
              lang="en-US"
              min="0001-01-01"
              max="9999-12-31"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  if (input.current?.checkValidity() && draft) {
                    onChange(draft);
                    close();
                  }
                }
              }}
            />
            <button
              type="button"
              className="button button-primary"
              disabled={!draft}
              onClick={() => {
                if (input.current?.reportValidity()) {
                  onChange(draft);
                  close();
                }
              }}
            >
              Apply date
            </button>
          </div>
        )}
      </div>
    );
  },
);
