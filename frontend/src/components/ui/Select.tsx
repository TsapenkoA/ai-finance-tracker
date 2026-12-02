import { forwardRef, useEffect, useId, useRef, useState } from "react";
import type { AriaAttributes } from "react";

import { Icon } from "./Icon";
import type { IconName } from "./Icon";

interface SelectProps extends AriaAttributes {
  id?: string;
  label: string;
  value: string;
  options: { value: string; label: string; icon?: IconName }[];
  onChange: (value: string) => void;
  onBlur?: () => void;
  disabled?: boolean;
  icon?: IconName;
  prefix?: string;
  placement?: "top" | "bottom";
}

export const Select = forwardRef<HTMLButtonElement, SelectProps>(
  function Select(
    {
      label,
      value,
      options,
      onChange,
      onBlur,
      disabled,
      icon,
      prefix = "",
      placement = "bottom",
      ...attributes
    },
    ref,
  ) {
    const listId = useId();
    const root = useRef<HTMLDivElement>(null);
    const [open, setOpen] = useState(false);
    const [active, setActive] = useState(0);
    const selected = Math.max(
      0,
      options.findIndex((option) => option.value === value),
    );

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
      if (open)
        document
          .getElementById(`${listId}-${active}`)
          ?.scrollIntoView({ block: "nearest" });
    }, [open, active, listId]);

    function choose(index: number) {
      if (options[index]) onChange(options[index].value);
      setOpen(false);
    }

    return (
      <div className="custom-select" ref={root}>
        <button
          {...attributes}
          ref={ref}
          type="button"
          className="select-trigger"
          role="combobox"
          aria-label={label}
          aria-expanded={open && !disabled}
          aria-controls={open ? listId : undefined}
          aria-haspopup="listbox"
          aria-activedescendant={open ? `${listId}-${active}` : undefined}
          disabled={disabled}
          onBlur={() => {
            setOpen(false);
            onBlur?.();
          }}
          onClick={() => {
            setActive(selected);
            setOpen(!open);
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape" && open) {
              event.preventDefault();
              event.stopPropagation();
              setOpen(false);
            } else if (event.key === "Tab") setOpen(false);
            else if (
              ["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)
            ) {
              event.preventDefault();
              setOpen(true);
              setActive(
                event.key === "Home"
                  ? 0
                  : event.key === "End"
                    ? options.length - 1
                    : !open
                      ? selected
                      : Math.max(
                          0,
                          Math.min(
                            options.length - 1,
                            active + (event.key === "ArrowDown" ? 1 : -1),
                          ),
                        ),
              );
            } else if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              if (open) choose(active);
              else {
                setActive(selected);
                setOpen(true);
              }
            } else if (
              event.key.length === 1 &&
              !event.ctrlKey &&
              !event.metaKey
            ) {
              const ordered = [...options.keys()]
                .slice(active + 1)
                .concat([...options.keys()].slice(0, active + 1));
              const match = ordered.find((index) =>
                options[index].label
                  .toLowerCase()
                  .startsWith(event.key.toLowerCase()),
              );
              if (match !== undefined) {
                event.preventDefault();
                setOpen(true);
                setActive(match);
              }
            }
          }}
        >
          {(options[selected]?.icon || icon) && (
            <Icon name={options[selected]?.icon ?? icon!} />
          )}
          <span>
            {prefix}
            {options[selected]?.label ?? value}
          </span>
          <Icon name="down" />
        </button>
        {open && !disabled && (
          <div
            id={listId}
            role="listbox"
            aria-label={label}
            className={`select-options select-options-${placement}`}
          >
            {options.map((option, index) => (
              <div
                key={option.value}
                id={`${listId}-${index}`}
                role="option"
                aria-selected={value === option.value}
                className={index === active ? "is-active" : undefined}
                onPointerMove={() => setActive(index)}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => choose(index)}
              >
                <span className="select-option-label">
                  {option.icon && <Icon name={option.icon} />}
                  {option.label}
                </span>
                {value === option.value && <Icon name="check" />}
              </div>
            ))}
          </div>
        )}
      </div>
    );
  },
);
