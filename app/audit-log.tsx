import { useMemo, useState } from "react";
import { ArrowDownWideNarrow, ArrowUpWideNarrow, BadgeDollarSign, CalendarDays, Compass, Luggage, Users, ClipboardList } from "lucide-react";
import { zonedDateKey } from "@/lib/itinerary";
import styles from "./audit-log.module.css";

export type AuditEntry = { id: string; at: number; category: "Itinerary" | "Expense" | "Traveler" | "Packing" | "Trip"; action: string; detail: string; actor: string };

const icons = new Map([
  ["Expenses", BadgeDollarSign], ["Travelers", Users], ["Packing", Luggage],
  ["Itinerary", CalendarDays], ["Trip", Compass],
]);

function categoryName(category: string) {
  return category === "Expense" ? "Expenses" : category === "Traveler" ? "Travelers" : category;
}

export default function AuditLog({ entries, query, clearSearch, timezone, today }: {
  entries: AuditEntry[]; query: string; clearSearch: () => void; timezone: string; today: string;
}) {
  const [filter, setFilter] = useState("All");
  const [newest, setNewest] = useState(true);
  const Sort = newest ? ArrowDownWideNarrow : ArrowUpWideNarrow;
  const { dates, times, records } = useMemo(() => {
    const dates = new Intl.DateTimeFormat("en-US", { timeZone: timezone, weekday: "short", month: "short", day: "numeric", year: "numeric" });
    const times = new Intl.DateTimeFormat("en-US", { timeZone: timezone, hour: "numeric", minute: "2-digit" });
    const records = [...entries].sort((a,b) => newest ? b.at-a.at : a.at-b.at).map(entry => {
      const category = categoryName(entry.category);
      const day = zonedDateKey(new Date(entry.at), timezone);
      const search = [category, entry.action, entry.detail, entry.actor, day, dates.format(entry.at),
        times.format(entry.at), day === today ? "today" : ""].join(" ").toLowerCase().replaceAll(",", "");
      return { entry, day, category, search };
    });
    return { dates, times, records };
  }, [entries, newest, timezone, today]);
  const counts = new Map<string,number>();
  const groups = new Map<string, AuditEntry[]>();
  const keywords = query.toLowerCase().trim().split(/\s+/);
  let count = 0;
  for (const { entry, day, category, search } of records) {
    if (!keywords.every(word => search.includes(word.replaceAll(",", "")))) continue;
    count++;
    counts.set(category, (counts.get(category) ?? 0) + 1);
    if (filter !== "All" && category !== filter) continue;
    if (!groups.has(day)) groups.set(day, []);
    groups.get(day)!.push(entry);
  }
  const tabs = ["All", ...Array.from(new Set(entries.map(e => categoryName(e.category)))).sort()];
  return <div className="page">
    <section className={styles.log} aria-label="Audit log">
      <div className={styles.top}>
        <h1>Audit log</h1>
        <button type="button" onClick={() => setNewest(!newest)}>
          <Sort size={16} aria-hidden="true"/>{newest ? "Newest first" : "Oldest first"}
        </button>
      </div>
      <div className={styles.filters} role="group" aria-label="Filter activity by category">
        {tabs.map(tab => <button key={tab} type="button" aria-pressed={tab === filter} onClick={() => setFilter(tab)}>
          {tab}<span>{tab === "All" ? count : counts.get(tab) ?? 0}</span>
        </button>)}
      </div>
      {Array.from(groups, ([day, rows]) => <section key={day}>
        <h2 className={styles.date}>
          {day === today && <strong>Today</strong>}
          {dates.format(rows[0].at)}
        </h2>
        <ul>{rows.map(entry => {
          const category = categoryName(entry.category);
          const Icon = icons.get(category) ?? ClipboardList;
          return <li key={entry.id} data-category={category}>
            <Icon size={18} aria-hidden="true"/>
            <div>
              <p>{entry.detail}</p>
              <div className={styles.meta}><span>{category}</span><span>{entry.action}</span><span>{entry.actor}</span></div>
            </div>
            <time dateTime={new Date(entry.at).toISOString()}>{times.format(entry.at)}</time>
          </li>;
        })}</ul>
      </section>)}
      {!groups.size && <div className={styles.empty} role="status">
        {entries.length ? <>No matching changes.<button type="button" onClick={() => { setFilter("All"); clearSearch(); }}>Clear filters</button></> : "No changes recorded yet."}
      </div>}
    </section>
  </div>;
}
