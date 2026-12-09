import { useState } from "react";
import { CalendarIcon } from "lucide-react";
import { format, parseISO } from "date-fns";
import { Calendar } from "@/components/ui/primitives/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/primitives/popover";
import { Button } from "@/components/ui/primitives/button";
import { useMobile } from "@/hooks/use-mobile";
import { dateLabel } from "@/lib/format";

export function DateField({
  value,
  onChange,
  label = "Date",
  id,
}: {
  value: string;
  onChange: (value: string) => void;
  label?: string;
  id?: string;
}) {
  const [open, setOpen] = useState(false);
  const mobile = useMobile();
  if (mobile)
    return (
      <input
        id={id}
        type="date"
        aria-label={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        required
      />
    );
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          id={id}
          variant="outline"
          className="w-full justify-start"
          aria-label={`${label}: ${value ? dateLabel(value) : "Choose date"}`}
        >
          <CalendarIcon />
          {value ? dateLabel(value) : "Choose date"}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align="start">
        <Calendar
          mode="single"
          selected={value ? parseISO(value) : undefined}
          defaultMonth={value ? parseISO(value) : undefined}
          onSelect={(day) => {
            if (day) {
              onChange(format(day, "yyyy-MM-dd"));
              setOpen(false);
            }
          }}
          captionLayout="dropdown"
          startMonth={new Date(1900, 0)}
          endMonth={new Date(2200, 11)}
        />
      </PopoverContent>
    </Popover>
  );
}
