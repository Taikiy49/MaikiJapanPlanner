import { CalendarDays, ChevronDown, Copy } from "lucide-react";

const dayFormat = new Intl.DateTimeFormat("en-US", {
  weekday: "short", month: "short", day: "numeric", year: "numeric",
});

export function DayPicker({ dates, today, onJump }: {
  dates: string[];
  today: string;
  onJump: (date: string) => void;
}) {
  if (dates.length < 2) return null;
  return <label className="day-picker">
    <CalendarDays size={17} aria-hidden="true" /> Jump to day <ChevronDown size={16} aria-hidden="true" />
    <select aria-label="Jump to day" value="" onChange={event => onJump(event.target.value)}>
      <option value="" disabled>Jump to day</option>
      {dates.map(date => <option key={date} value={date}>
        {date === today ? "Today · " : ""}{dayFormat.format(new Date(date + "T12:00"))}
      </option>)}
    </select>
  </label>;
}

export function CopyButton({ label, text, notify }: {
  label: string;
  text: string;
  notify: (message: string) => void;
}) {
  return <button type="button" className="copy-detail" title={label} aria-label={label}
    onClick={async () => {
      try {
        await navigator.clipboard.writeText(text);
        notify("Copied to clipboard");
      } catch {
        notify("Copy failed. Check your clipboard permissions.");
      }
    }}><Copy size={16} aria-hidden="true" /></button>;
}
