import { guard } from "@/lib/auth";
import { generateText } from "ai";

export async function POST(request: Request) {
  const denied = await guard(request);
  if (denied) return denied;
  const { question, context } = await request.json();
  if (!question || typeof question !== "string") {
    return Response.json({ error: "Ask a trip-planning question." }, { status: 400 });
  }
  // The gateway SDK can read Vercel's request-scoped OIDC token.
  const schedule = scheduleAnswer(question, context);
  if (schedule) return Response.json({ text: schedule });
  try {
    const { text } = await generateText({
      model: "openai/gpt-4.1-mini",
      system:
        "You are Miaki, a concise, practical group-trip planner. Use only the supplied trip context. Answer the specific question first. Include only relevant details. When requested, flag timing conflicts, missing confirmations, accessibility or child-related considerations, weather-dependent assumptions, and fair group coordination. Never claim live availability, prices, opening hours, flight status, or safety conditions unless present in the context. Give a short prioritized answer with concrete next actions.",
      prompt: `Trip context:\n${JSON.stringify(context)}\n\nTraveler question: ${question}`,
    });
    return Response.json({ configured: true, text });
  } catch (error) {
    console.error("[api/assistant] generation failed", { type: error instanceof Error ? error.name : "unknown" });
    return Response.json({ configured: true, error: "The assistant is temporarily unavailable." }, { status: 502 });
  }
}

type Entry = { date: string; time?: string; title: string; place?: string; location?: string; hoursPending?: boolean };

function scheduleAnswer(question: string, context: { today?: string; plans?: Entry[]; reservations?: Entry[] }) {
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
