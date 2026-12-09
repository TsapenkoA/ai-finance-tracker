import { CalendarRange } from "lucide-react";
import { Button } from "@/components/ui/primitives/button";

export function PeriodPicker({
  value,
  month,
  onChange,
  label = "Selected month",
}: {
  value: string;
  month: string;
  onChange: (value: string) => void;
  label?: string;
}) {
  return (
    <div className="period-picker">
      <label>
        {label}
        <input
          type="month"
          aria-label={label}
          value={value === "all" ? month : value}
          onChange={(event) => {
            if (/^\d{4}-\d{2}$/.test(event.target.value)) onChange(event.target.value);
          }}
        />
      </label>
      <Button
        variant={value === "all" ? "default" : "outline"}
        onClick={() => onChange(value === "all" ? month : "all")}
        aria-pressed={value === "all"}
      >
        <CalendarRange />
        All time
      </Button>
    </div>
  );
}
