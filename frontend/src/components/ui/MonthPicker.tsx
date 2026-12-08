import { useEffect, useId, useRef, useState } from "react";
import { monthLabel, monthNames } from "../../lib/months";
import { Icon } from "./Icon";

export function MonthPicker({
  label,
  value,
  disabled,
  onChange,
}: {
  label: string;
  value: string;
  disabled?: boolean;
  onChange: (month: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [year, setYear] = useState(value.slice(0, 4));
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const id = useId();
  const validYear = /^\d{1,4}$/.test(year) && Number(year) > 0;
  useEffect(() => {
    function outside(event: PointerEvent) {
      if (event.target instanceof Node && !root.current?.contains(event.target))
        setOpen(false);
    }
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, []);
  useEffect(() => {
    if (open) root.current?.querySelector<HTMLInputElement>("input")?.focus();
  }, [open]);
  return (
    <div
      className="month-picker"
      ref={root}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape" && open) {
          event.preventDefault();
          event.stopPropagation();
          setOpen(false);
          trigger.current?.focus();
        }
      }}
    >
      <span className="period-label">{label}</span>
      <button
        ref={trigger}
        type="button"
        className="month-trigger"
        disabled={disabled}
        aria-label={`${label}: ${monthLabel(value)}`}
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => {
          setYear(value.slice(0, 4));
          setOpen(!open);
        }}
      >
        <Icon name="calendar" />
        <span className="month-label-full">{monthLabel(value)}</span>
        <span className="month-label-short" aria-hidden="true">
          {monthLabel(value).replace(/^(\w{3})\w*/, "$1")}
        </span>
        <Icon name="down" />
      </button>
      {open && (
        <div
          id={id}
          role="group"
          aria-label={`${label} month picker`}
          className="month-popover"
        >
          <label>
            Year
            <input
              aria-label={`${label} year`}
              type="text"
              inputMode="numeric"
              value={year}
              maxLength={4}
              aria-invalid={!validYear}
              onChange={(event) => setYear(event.target.value)}
            />
          </label>
          <div className="month-grid">
            {monthNames.map((name, index) => {
              const month = `${year.padStart(4, "0")}-${String(index + 1).padStart(2, "0")}`;
              return (
                <button
                  key={name}
                  type="button"
                  disabled={!validYear}
                  aria-pressed={month === value}
                  onClick={() => {
                    onChange(month);
                    setOpen(false);
                    trigger.current?.focus();
                  }}
                >
                  {name.slice(0, 3)}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
