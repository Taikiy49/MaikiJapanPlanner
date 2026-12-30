type Entry = { date: string; time?: string; title: string; place?: string; location?: string; hoursPending?: boolean; arrivalTime?: string; endTime?: string; confirmation?: string; kind?: string };

type Context = { today?: string; plans?: Entry[]; reservations?: Entry[]; packing?: { total: number; packed: number; remaining?: string[] } };

function scheduleAnswer(question: string, context: Context) {
  const match = question.trim().match(/^(?:what (?:are we doing|do we have(?: planned)?|is planned)|what['’]s (?:planned|on the schedule)|show (?:me )?(?:our |the )?(?:schedule|itinerary)) (?:on |for )?(monday|tuesday|wednesday|thursday|friday|saturday|sunday|today|tomorrow)[?!.]*$/i);
  if (!match || !context?.today) return;
  const day = match[1].toLowerCase();
  const date = new Date(context.today + "T00:00:00Z");
  if (isNaN(date.getTime())) return;
  const weekdays = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
  const offset = day === "today" ? 0 : day === "tomorrow" ? 1 : (weekdays.indexOf(day) - date.getUTCDay() + 7) % 7;
  date.setUTCDate(date.getUTCDate() + offset);
  const key = date.toISOString().slice(0, 10);
  const heading = date.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" });
  const entries = [...(context.plans || []), ...(context.reservations || [])]
    .filter(entry => entry.date === key)
    .sort((a, b) => (a.time || "99").localeCompare(b.time || "99"));
  if (!entries.length) return `Nothing scheduled for ${heading}.`;
  return [heading, ...entries.map(entry => {
    const [hour, minute] = (entry.time || "").split(":");
    const time = !hour || entry.hoursPending ? "Time TBD" : `${Number(hour) % 12 || 12}:${minute} ${Number(hour) >= 12 ? "PM" : "AM"}`;
    const location = entry.place || entry.location;
    return `• ${time} — ${entry.title}${location && !location.startsWith("http") ? " at " + location : ""}`;
  })].join("\n");
}

function minutes(t?: string) {
  if (!t || !/^([01]\d|2[0-3]):[0-5]\d$/.test(t)) return;
  return Number(t.slice(0,2)) * 60 + Number(t.slice(3));
}

function clock(n: number) {
  const h = Math.floor(n / 60) % 24;
  return `${h % 12 || 12}:${String(n % 60).padStart(2,"0")} ${h < 12 ? "AM" : "PM"}`;
}

export function tripCheck(question: string, context: Context) {
  const q = question.trim().toLowerCase();
  const schedule = scheduleAnswer(q === "make today easier" ? "show schedule today" : q, context);
  if (schedule) return schedule;
  const bookings = context.reservations ?? [];
  const lines: string[] = [];
  if (/^(find schedule problems|check (our |my )?schedule|schedule conflicts)[?!.]*$/.test(q)) {
    const events = [...(context.plans ?? []), ...bookings].flatMap(e => {
      const start = minutes(e.time);
      if (start === undefined || e.hoursPending || !e.date) return [];
      const day = Date.parse(e.date + "T00:00:00Z") / 60000;
      if (!Number.isFinite(day)) return [];
      const end = minutes(e.arrivalTime || e.endTime) ?? start;
      return [{...e, start: day + start, end: day + end + (end < start ? 1440 : 0)}];
    }).sort((a,b) => a.start - b.start);
    if (!events.length) return "No timed entries to compare yet.";
    for (const [i, a] of events.entries()) {
      for (let j = i + 1; j < events.length; j++) {
        const b = events[j];
        const gap = b.start - a.end;
        if (gap >= 30) break;
        const issue = a.start === b.start ? "Same start time" : gap < 0 ? "Overlap" : `Only ${gap} min between plans`;
        lines.push(`${b.date} · ${issue} — ${a.title} (${clock(a.start)}${a.end > a.start ? "–" + clock(a.end) : ""}) and ${b.title} (${clock(b.start)}).`);
        if (lines.length === 10) break;
      }
      if (lines.length === 10) break;
    }
    if (!lines.length) return `No overlaps or gaps under 30 minutes found across ${events.length} timed entries. Travel times aren’t included.`;
    return "Check these times first. Times are compared as entered, without travel or time-zone adjustments.\n" + lines.map(l => "• " + l).join("\n");
  }
  if (/^(what am i forgetting|check our bookings)[?!.]*$/.test(q)) {
    const missing = bookings.filter(b => !b.confirmation?.trim());
    lines.push(!bookings.length ? "No bookings saved." : missing.length ? "No confirmation saved for " + missing.map(b => b.title).join(", ") + "." : "All saved bookings have confirmation details.");
    if (q.startsWith("what") && context.packing) {
      const { total, packed, remaining } = context.packing;
      lines.push(remaining?.length ? "Still to pack — " + remaining.join(", ") : `${packed} of ${total} items packed.`);
    }
    return lines.join("\n");
  }
}
