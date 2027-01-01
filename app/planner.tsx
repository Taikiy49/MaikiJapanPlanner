"use client";
import { DayPicker, CopyButton } from "./planner-tools";
import { expenseCsv, packingLines, tripTiming } from "@/lib/planner-tools";
import AuditLog, { type AuditEntry } from "./audit-log";
import Profiles from "./profiles";
import Dropdown from "./dropdown";
import { useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties } from "react";
import useSidebarEdgeDrag from "./useSidebarEdgeDrag";
import Budget from "./budget";
import packUI from "./packing.module.css";
import Notes from "./notes";
import "./dashboard.css";
import { itineraryDates, zonedDateKey } from "@/lib/itinerary";
import { BudgetData, emptyBudget } from "@/lib/budget";
import {
  AlertTriangle, ArrowLeft, ArrowRight, BadgeDollarSign, CalendarDays, ChevronDown, Columns3, List, CirclePlus, Compass, ExternalLink, Hotel as HotelIcon,
  Car, Check, NotebookPen, PanelLeft, ClipboardList, Download, Luggage, Pencil, Plane, Printer, Redo2, Search, ShoppingBag,
  Ellipsis, Plus, Sparkles, Tickets, TrainFront, Trash2, Undo2, Users, Utensils, WalletCards, X,
} from "lucide-react";

const sidebarWidths = { expanded: 10.5, collapsed: 3.5 };

type Person = { account?: string; id: number; name: string; color: string };
type Expense = {
  id: number;
  name: string;
  category: string;
  amount: number | null;
  paidBy: number;
  splitWith: number[];
  date: string;
  notes?: string;
};
type Plan = {
  id: number;
  date: string;
  title: string;
  place: string;
  type: "Activity" | "Travel" | "Food";
  time: string;
  endTime?: string;
  notes?: string;
  hoursPending?: boolean;
  done?: boolean;
  mapUrl?: string;
};
type Payment = { from: Person; to: Person; amount: number };
type Reservation = {
  id: number;
  kind: "Flight" | "Hotel" | "Dining" | "Tickets" | "Transport" | "Other";
  title: string;
  date: string;
  time: string;
  confirmation: string;
  location: string;
  notes?: string;
  flightNumber?: string;
  arrivalTime?: string;
};
type Decision = {
  id: number;
  question: string;
  options: Array<{ label: string; votes: number }>;
};
type TripLink = { id: number; label: string; url: string };
type PackingItem = { id: string; text: string; ownerId: number };
type EditTarget =
  | { type: "plan"; item: Plan }
  | { type: "reservation"; item: Reservation }
  | { type: "expense"; item: Expense }
  | { type: "packing"; item: PackingItem }
  | { type: "link"; item: TripLink };
type SharedPlannerState = {
  tripName: string;
  plans: Plan[];
  people: Person[];
  expenses: Expense[];
  reservations: Reservation[];
  decisions: Decision[];
  tripLinks: TripLink[];
  tripNotes: string;
  packing: PackingItem[];
  packed: string[];
  timezone: string;
  auditLog?: AuditEntry[];
};
type TripRecord = SharedPlannerState & { id: string; createdAt: number };
type PlannerState = { version: 2; activeTripId: string; trips: TripRecord[]; budget?: BudgetData };
const palette = [
  "#3975ad",
  "#6b9dcc",
  "#244f7d",
  "#83add3",
  "#4f86bb",
  "#9abddd",
];
const timezones = [
  ["Pacific/Honolulu", "Honolulu"],
  ["America/Los_Angeles", "Los Angeles"],
  ["America/Denver", "Denver"],
  ["America/Chicago", "Chicago"],
  ["America/New_York", "New York"],
  ["Europe/London", "London"],
  ["Asia/Tokyo", "Tokyo"],
  ["Australia/Sydney", "Sydney"],
] as const;
function minutesFromTime(time: string) {
  if (!time) return 24 * 60;
  const match = time.trim().match(/^(\d{1,2}):(\d{2})(?:\s*(AM|PM))?$/i);
  if (!match) return 24 * 60;
  let hour = Number(match[1]);
  if (match[3]) {
    hour %= 12;
    if (match[3].toUpperCase() === "PM") hour += 12;
  }
  return hour * 60 + Number(match[2]);
}
function chronological<T extends { date: string; time: string }>(items: T[]) {
  return [...items].sort((a, b) =>
    a.date.localeCompare(b.date) || minutesFromTime(a.time) - minutesFromTime(b.time),
  );
}
function shortDate(date: string) {
  return new Date(`${date}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}
function tripRange(days: string[]) {
  if (!days.length) return "Your trip";
  const format = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric" });
  return format.formatRange(new Date(days[0] + "T12:00"), new Date(days[days.length - 1] + "T12:00"));
}

function friendlyTime(time: string) {
  if (!time) return "Any time";
  if (/\b(?:AM|PM)\b/i.test(time)) return time;
  const match = time.match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return time;
  const hour = Number(match[1]);
  return `${hour % 12 || 12}:${match[2]} ${hour >= 12 ? "PM" : "AM"}`;
}
// Keep one place per line in the existing shared text fields.
function LocationFields({ initial = "", flight }: { initial: string; flight: boolean }) {
  const [rows, setRows] = useState(() => initial.split("\n").map((value, id) => ({ id, value })));
  const nextId = useRef(rows.length);
  const group = useRef<HTMLDivElement>(null);
  const focusIndex = useRef<number | null>(null);
  useEffect(() => {
    if (focusIndex.current === null) return;
    group.current?.querySelectorAll("input")[focusIndex.current]?.focus();
    focusIndex.current = null;
  }, [rows]);

  return <div className="location-fields" ref={group}>
    {rows.map(({ id, value }, index) => (
      <div key={id}>
        <Field name="location" label={index ? `Location ${index + 1}` : flight ? "Route or airports (optional)" : "Location (optional)"}
          placeholder={flight && !index ? "e.g. HNL to NRT" : "Address or venue"} required={false} defaultValue={value} />
        {rows.length > 1 && <button type="button" aria-label={`Remove location ${index + 1}`} onClick={() => {
          focusIndex.current = Math.min(index, rows.length - 2);
          setRows(rows.filter(row => row.id !== id));
        }}><X size={16} /></button>}
      </div>
    ))}
    <button type="button" onClick={() => {
      focusIndex.current = rows.length;
      setRows([...rows, { id: nextId.current++, value: "" }]);
    }}><CirclePlus size={15} /> Add location</button>
  </div>;
}

function MapLocation({ place = "", mapUrl }: { place: string; mapUrl?: string }) {
  if (place.includes("\n")) return <span className="map-stops">
    {place.split("\n").map((stop, index) => <MapLocation key={index} place={stop} mapUrl={index === 0 ? mapUrl : undefined} />)}
  </span>;
  const query = place.trim().replace(/\s*\(tentative\)$/i, "").replace(/\?$/, "");
  if (!query || /^(?:TBA|TBD|Location TBA|[A-Z]{3} to [A-Z]{3})$/i.test(query)) return <>{place}</>;

  const route = query.split(" → ");
  const savedUrl = mapUrl || place.trim();
  const href = /^https?:\/\//i.test(savedUrl)
    ? savedUrl
    : route.length === 2
      ? `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(route[0])}&destination=${encodeURIComponent(route[1])}`
      : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;

  return (
    <a className="map-location" href={href} target="_blank" rel="noopener noreferrer"
      aria-label={`${place} — open ${href.includes("google.com/maps/") ? "in Google Maps" : "link"} in a new tab`}>
      {place}{"\u00a0"}<ExternalLink size={12} aria-hidden="true" />
    </a>
  );
}

function flightStatusUrl(flightNumber: string) {
  return `https://www.google.com/search?q=${encodeURIComponent(`${flightNumber} flight status`)}`;
}
function normalizeTime(time: string) {
  const value = time.trim();
  if (!value || /^any time$/i.test(value)) return "";
  const twelveHour = value.match(/^(\d{1,2})(?::(\d{2}))?\s*(AM|PM)$/i);
  if (twelveHour) {
    let hour = Number(twelveHour[1]) % 12;
    if (twelveHour[3].toUpperCase() === "PM") hour += 12;
    return `${String(hour).padStart(2, "0")}:${twelveHour[2] || "00"}`;
  }
  const twentyFourHour = value.match(/^([01]?\d|2[0-3]):([0-5]\d)$/);
  return twentyFourHour ? `${twentyFourHour[1].padStart(2, "0")}:${twentyFourHour[2]}` : value;
}
const cash = (n: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(
    n,
  );
function defaultPair(): Person[] {
  return ["Mia", "Taiki"].map((name,i) => ({ id:i+1, account:name, name, color:palette[i] }));
}

const tripPreference = "miaki-selected-trip";

function rememberedTrip() {
  try {
    return sessionStorage.getItem(tripPreference) || localStorage.getItem(tripPreference);
  } catch { return null; }
}

function rememberTrip(id: string) {
  // A reload restores this tab. A new window starts on the last trip visited.
  try { sessionStorage.setItem(tripPreference, id); } catch { /* Optional preference. */ }
  try { localStorage.setItem(tripPreference, id); } catch { /* Storage may be blocked. */ }
}

// Normalize every trip on read, so opening an older record doesn't look like
// a data edit to autosave or undo. Preserve fields from other planner versions.
function normalizeTrip(trip: TripRecord): TripRecord {
  const rawPacking = Array.isArray(trip.packing) ? trip.packing : [];
  const legacyPacked = Array.isArray(trip.packed) ? trip.packed : [];
  const packing: PackingItem[] = rawPacking.map((item, index) =>
    typeof item === "string"
      ? { id: `legacy-${index}-${item}`, text: item, ownerId: trip.people?.[0]?.id || 0 }
      : item,
  );
  return {
    ...trip,
    tripName: trip.tripName || "Our next adventure",
    plans: Array.isArray(trip.plans) ? trip.plans : [],
    people: Array.isArray(trip.people) && trip.people.length ? trip.people : defaultPair(),
    expenses: Array.isArray(trip.expenses) ? trip.expenses : [],
    reservations: Array.isArray(trip.reservations) ? trip.reservations : [],
    decisions: Array.isArray(trip.decisions) ? trip.decisions : [],
    tripLinks: Array.isArray(trip.tripLinks) ? trip.tripLinks : [],
    tripNotes: trip.tripNotes || "",
    packing,
    packed: packing.filter((item, index) =>
      legacyPacked.includes(item.id) || (typeof rawPacking[index] === "string" && legacyPacked.includes(String(rawPacking[index]))),
    ).map(item => item.id),
    auditLog: Array.isArray(trip.auditLog) ? trip.auditLog : [],
    timezone: timezones.some(([value]) => value === trip.timezone) ? trip.timezone : "Pacific/Honolulu",
  };
}

function normalizePlannerState(state: SharedPlannerState | PlannerState): PlannerState {
  if ("trips" in state && Array.isArray(state.trips) && state.trips.length) {
    const activeTripId = state.trips.some(trip => trip.id === state.activeTripId) ? state.activeTripId : state.trips[0].id;
    return { version: 2, activeTripId, budget: state.budget || emptyBudget(), trips: state.trips.map(normalizeTrip) };
  }
  const first = normalizeTrip({ ...state as SharedPlannerState, id: "trip-original", createdAt: Date.now() });
  return { version: 2, activeTripId: first.id, budget: emptyBudget(), trips: [first] };
}

function ledger(people: Person[], expenses: Expense[]) {
  const balances = new Map(people.map((p) => [p.id, 0]));
  expenses.forEach((e) => {
    const amount = e.amount;
    if (amount == null) return;
    const ids = e.splitWith.filter((id) => balances.has(id));
    if (!ids.length || !balances.has(e.paidBy)) return;
    balances.set(e.paidBy, (balances.get(e.paidBy) || 0) + amount);
    ids.forEach((id) =>
      balances.set(id, (balances.get(id) || 0) - amount / ids.length),
    );
  });
  const debtors = people
      .map((person) => ({ person, amount: -(balances.get(person.id) || 0) }))
      .filter((x) => x.amount > 0.005),
    creditors = people
      .map((person) => ({ person, amount: balances.get(person.id) || 0 }))
      .filter((x) => x.amount > 0.005),
    payments: Payment[] = [];
  let d = 0,
    c = 0;
  while (d < debtors.length && c < creditors.length) {
    const amount = Math.min(debtors[d].amount, creditors[c].amount);
    payments.push({ from: debtors[d].person, to: creditors[c].person, amount });
    debtors[d].amount -= amount;
    creditors[c].amount -= amount;
    if (debtors[d].amount < 0.005) d++;
    if (creditors[c].amount < 0.005) c++;
  }
  return { balances, payments };
}

export default function Home() {
  const [tab, setTab] = useState("Overview"),
    [tripName, setTripName] = useState("Our next adventure"),
    [plans, setPlans] = useState<Plan[]>([]),
    [people, setPeople] = useState<Person[]>([]),
    [expenses, setExpenses] = useState<Expense[]>([]),
    [reservations, setReservations] = useState<Reservation[]>([]),
    [decisions, setDecisions] = useState<Decision[]>([]),
    [tripLinks, setTripLinks] = useState<TripLink[]>([]),
    [tripNotes, setTripNotes] = useState(""),
    [packing, setPacking] = useState<PackingItem[]>([]),
    [packFilter, setPackFilter] = useState("All"),
    [packed, setPacked] = useState<string[]>([]),
    [auditLog, setAuditLog] = useState<AuditEntry[]>([]),
    [budget, setBudget] = useState<BudgetData>(emptyBudget),
    [selectedExpenseFilter, setExpenseFilter] = useState(""),
    [retry, setRetry] = useState(0),
    [query, setQuery] = useState(""),
    [modal, setModal] = useState<"plan" | "expense" | "person" | "reservation" | "link" | "packing" | "trip" | "rename-trip" | null>(null),
    [toast, setToast] = useState(""),
    [timezone, setTimezone] = useState("Pacific/Honolulu"),
    [now, setNow] = useState<Date | null>(null),
    [ready, setReady] = useState(false),
    [syncStatus, setSyncStatus] = useState("Connecting…"),
    [sidebarOpen, setSidebarOpen] = useState(true),
    [mobileMenuOpen, setMobileMenuOpen] = useState(false),
    [itineraryLayout, setItineraryLayout] = useState<"list" | "horizontal">("list"),
    [planDefaultDate, setPlanDefaultDate] = useState(""),
    [entryKind, setEntryKind] = useState<Plan["type"] | Reservation["kind"]>("Activity"),
    [trips, setTrips] = useState<TripRecord[]>([]),
    [activeTripId, setActiveTripId] = useState(""),
    [historyStatus, setHistoryStatus] = useState({ undo: false, redo: false }),
    [editing, setEditing] = useState<EditTarget | null>(null);
  const sidebarRef = useRef<HTMLElement>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const tripMenu = useRef<HTMLDetailsElement>(null);
  function closeTripMenu() {
    if (!tripMenu.current) return;
    tripMenu.current.open = false;
    tripMenu.current.querySelector("summary")?.focus({ preventScroll: true });
  }
  useEffect(() => {
    function escape(event: KeyboardEvent) {
      if (event.key === "Escape" && tripMenu.current?.open) closeTripMenu();
    }
    function outside(event: Event) {
      const menu = tripMenu.current;
      const target = event.target;
      if (!menu?.open || !(target instanceof Node) || menu.contains(target)) return;
      // WebKit focuses the enclosing workspace on pointerdown, before the
      // button gets its click. A real outside press still closes the menu.
      if (event.type === "focusin" && target.contains(menu)) return;
      menu.open = false;
    }
    document.addEventListener("keydown", escape);
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    return () => {
      document.removeEventListener("keydown", escape);
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
    };
  }, []);
  const searchInput = useRef<HTMLInputElement>(null);
  const searchToggle = useRef<HTMLButtonElement>(null);
  const jumpDate = useRef("");
  const modalClose = useRef<HTMLButtonElement>(null);
  const mobileMenu = useRef<HTMLDialogElement>(null);
  const sidebarDrag = useSidebarEdgeDrag({
    open: sidebarOpen,
    onOpenChange: setSidebarOpen,
    onDragEnd: undefined,
    measure: () => {
      if (!sidebarRef.current || !window.matchMedia("(min-width: 901px)").matches) return null;
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
      return { expandedWidth: sidebarWidths.expanded * rem, collapsedWidth: sidebarWidths.collapsed * rem };
    },
    enabled: !modal,
  });

  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 901px)");
    const closeOnDesktop = () => { if (desktop.matches) mobileMenu.current?.close(); };
    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, []);

  useLayoutEffect(() => {
    if (searchOpen) searchInput.current?.focus({ preventScroll: true });
  }, [searchOpen]);

  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if (modal || mobileMenu.current?.open || tab === "Mia Budget" || event.defaultPrevented || event.isComposing) return;
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "k") return;
      event.preventDefault();
      setSearchOpen(true);
      searchInput.current?.focus();
      searchInput.current?.select();
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, [modal, tab]);

  function closeSearch() {
    setSearchOpen(false);
    if (tab === "Audit Log") setAuditSearch({ trip: activeTripId, text: "" });
    else setQuery("");
    if (window.matchMedia("(max-width: 900px)").matches) searchToggle.current?.focus({ preventScroll: true });
    else searchInput.current?.focus({ preventScroll: true });
  }

  function navigate(name: string) {
    setQuery("");
    setAuditSearch({ trip: "", text: "" });
    setExpenseFilter("");
    setPackFilter("All");
    setSearchOpen(false);
    setToast("");
    mobileMenu.current?.close();
    if (name === tab) window.scrollTo(0, 0);
    setTab(name);
  }

  useLayoutEffect(() => {
    const date = jumpDate.current;
    jumpDate.current = "";
    const day = date && Array.from(itineraryBoard.current?.children ?? []).find(
      item => item.getAttribute("data-date") === date
    );
    if (day) focusDay(day);
    else window.scrollTo({ top: 0, behavior: "instant" });
  }, [tab, activeTripId, itineraryLayout]);

  function switchLayout(layout: "list" | "horizontal") {
    if (layout === itineraryLayout) return;
    const board = itineraryBoard.current;
    if (board) {
      const edge = board.getBoundingClientRect().left;
      const top = board.parentElement?.querySelector(".itinerary-view-toolbar")?.getBoundingClientRect().bottom ?? 0;
      // Follow the first visible date when changing between the list and the board.
      const visible = Array.from(board.children).find(day => {
        const rect = day.getBoundingClientRect();
        return itineraryLayout === "list" ? rect.bottom > top + 20 : rect.right > edge + 20;
      });
      jumpDate.current = visible?.getAttribute("data-date") || "";
    }
    setItineraryLayout(layout);
  }

  function focusDay(day: Element) {
    if (day instanceof HTMLElement) day.focus({ preventScroll: true });
    day.scrollIntoView({ block: "start", inline: "start", behavior: "instant" });
  }
  function jumpToDay(date: string) {
    const day = Array.from(itineraryBoard.current?.children ?? []).find(node => node.getAttribute("data-date") === date);
    if (day) {
      rememberAgendaDate(date);
      focusDay(day);
    }
  }
  function openDay(date: string) {
    jumpDate.current = date;
    rememberAgendaDate(date);
    setQuery("");
    setSearchOpen(false);
    setTab("Itinerary");
  }

  function closeModal() {
    setEditing(null);
    setModal(null);
  }
  function openMobileMenu() {
    if (!mobileMenu.current?.open) mobileMenu.current?.showModal();
    setMobileMenuOpen(true);
  }
  const itineraryBoard = useRef<HTMLDivElement>(null);
  const remoteUpdatedAt = useRef(0);
  // Keep the legacy shared default stable. Viewing a trip is local navigation.
  const sharedDefaultTrip = useRef("");
  const saveQueue = useRef<Promise<void>>(Promise.resolve());
  const queuedWrites = useRef(0);
  const lastSavedJson = useRef("");
  const currentJson = useRef("");
  const historyPast = useRef<string[]>([]);
  const historyFuture = useRef<string[]>([]);
  const historyCurrent = useRef("");
  const historyPending = useRef("");
  const historyTimer = useRef<number | null>(null);
  const historyApplying = useRef(false);
  const removalPending = useRef(false);

  useEffect(() => {
    if (!modal) return;
    const trigger = document.activeElement;
    const dialog = modalClose.current?.closest(".modal");
    if (!dialog?.contains(trigger)) {
      const amount = editing?.type === "expense" && editing.item.amount == null ? dialog?.querySelector<HTMLInputElement>('[name="amount"]') : null;
      const name = modal === "rename-trip" ? dialog?.querySelector<HTMLInputElement>('[name="name"]') : null;
      (amount || name || modalClose.current)?.focus({ preventScroll: true });
    }
    return () => {
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus({ preventScroll: true });
    };
  }, [modal, editing]);

  function loadTrip(trip: TripRecord) {
    if (trip.id !== activeTripId) {
      rememberTrip(trip.id);
      setActiveTripId(trip.id);
      setQuery("");
      setSearchOpen(false);
      setPackFilter("All");
      setExpenseFilter("");
    }
    setTripName(trip.tripName);
    setPlans(trip.plans);
    setPeople(trip.people);
    setExpenses(trip.expenses);
    setReservations(trip.reservations);
    setDecisions(trip.decisions);
    setTripLinks(trip.tripLinks);
    setTripNotes(trip.tripNotes);
    setPacking(trip.packing);
    setPacked(trip.packed);
    setAuditLog(trip.auditLog ?? []);
    setTimezone(trip.timezone);
  }

  function currentTripRecord(existing: TripRecord): TripRecord {
    return {
      ...existing, tripName, plans, people, expenses, reservations, decisions, tripLinks,
      tripNotes, packing, packed, timezone, auditLog,
    };
  }

  function applyPlannerState(planner: PlannerState) {
    const preferred = activeTripId || rememberedTrip();
    const selected = planner.trips.find(trip => trip.id === preferred)
      ?? planner.trips.find(trip => trip.id === planner.activeTripId)
      ?? planner.trips[0];
    sharedDefaultTrip.current = planner.activeTripId;
    setTrips(planner.trips);
    setBudget(planner.budget || emptyBudget());
    loadTrip(selected);
  }

  function currentPlannerState(): PlannerState {
    return {
      version: 2,
      activeTripId: sharedDefaultTrip.current,
      budget,
      trips: trips.map(trip => trip.id === activeTripId ? currentTripRecord(trip) : trip),
    };
  }

  function clearPendingHistory() {
    if (historyTimer.current !== null) window.clearTimeout(historyTimer.current);
    historyTimer.current = null;
    historyPending.current = "";
  }

  function commitPendingHistory() {
    if (!historyPending.current) return;
    historyPast.current = [...historyPast.current.slice(-49), historyPending.current];
    historyFuture.current = [];
    clearPendingHistory();
    setHistoryStatus({ undo: true, redo: false });
  }

  function announceRemoval(message: string) {
    // Keep a deletion separate from any typing or checks in the debounce window.
    commitPendingHistory();
    removalPending.current = true;
    setToast(message);
  }

  function undoChange() {
    commitPendingHistory();
    const target = historyPast.current.pop();
    if (!target) return;
    historyFuture.current.push(historyCurrent.current);
    historyApplying.current = true;
    applyPlannerState(JSON.parse(target));
    closeModal();
    setHistoryStatus({ undo: historyPast.current.length > 0, redo: true });
    setToast("Last change undone");
  }

  function redoChange() {
    commitPendingHistory();
    const target = historyFuture.current.pop();
    if (!target) return;
    historyPast.current.push(historyCurrent.current);
    historyApplying.current = true;
    applyPlannerState(JSON.parse(target));
    closeModal();
    setHistoryStatus({ undo: true, redo: historyFuture.current.length > 0 });
    setToast("Change restored");
  }

  const applyRemote = useEffectEvent(applyPlannerState);
  const readPlanner = useEffectEvent(currentPlannerState);
  const commitHistory = useEffectEvent(commitPendingHistory);
  useEffect(() => {
    fetch("/api/state", { cache: "no-store" })
      .then((response) => {
        if (response.status === 401) return window.location.replace("/");
        if (!response.ok) throw new Error("Could not load shared planner");
        return response.json();
      })
      .then(({ state, updatedAt }) => {
        const planner = normalizePlannerState(state);
        applyRemote(planner);
        const json = JSON.stringify(planner);
        lastSavedJson.current = currentJson.current = historyCurrent.current = json;
        historyPast.current = [];
        historyFuture.current = [];
        setHistoryStatus({ undo: false, redo: false });
        remoteUpdatedAt.current = updatedAt;
        setSyncStatus("Saved to shared database");
        setReady(true);
      })
      .catch(() => setSyncStatus("Database unavailable — changes are not saved"));
  }, []);
  useEffect(() => {
    // The planner displays minutes. Skip clock renders while the app is backgrounded.
    let timer: number;
    const updateClock = () => {
      clearTimeout(timer);
      if (document.hidden) return;
      setNow(new Date());
      timer = window.setTimeout(updateClock, 60000 - (Date.now() % 60000));
    };
    updateClock();
    document.addEventListener("visibilitychange", updateClock);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", updateClock);
    };
  }, []);
  useEffect(() => {
    if (!ready || !activeTripId) return;
    const json = JSON.stringify(readPlanner());
    if (!historyCurrent.current) {
      historyCurrent.current = json;
      return;
    }
    if (json === historyCurrent.current) return;
    if (!removalPending.current) setToast(message => message.endsWith(" removed") ? "" : message);
    if (historyApplying.current) {
      historyApplying.current = false;
      historyCurrent.current = json;
      return;
    }
    if (!historyPending.current) historyPending.current = historyCurrent.current;
    historyCurrent.current = json;
    if (removalPending.current) {
      removalPending.current = false;
      commitHistory();
      return;
    }
    if (historyTimer.current !== null) window.clearTimeout(historyTimer.current);
    historyTimer.current = window.setTimeout(() => commitHistory(), 450);
    return () => {
      if (historyTimer.current !== null) window.clearTimeout(historyTimer.current);
    };
  }, [tripName, plans, people, expenses, reservations, decisions, tripLinks, tripNotes, packing, packed, timezone, auditLog, budget, ready, trips, activeTripId]);
  useEffect(() => {
    function handleHistoryShortcut(event: KeyboardEvent) {
      if (modal || !(event.ctrlKey || event.metaKey)) return;
      const target = event.target as HTMLElement | null;
      if (target?.matches("input, textarea, select") || target?.isContentEditable) return;
      const redo = (event.key.toLowerCase() === "z" && event.shiftKey) || event.key.toLowerCase() === "y";
      const undo = event.key.toLowerCase() === "z" && !event.shiftKey;
      if (redo && historyFuture.current.length) {
        event.preventDefault();
        redoChange();
      } else if (undo && (historyPast.current.length || historyPending.current)) {
        event.preventDefault();
        undoChange();
      }
    }
    window.addEventListener("keydown", handleHistoryShortcut);
    return () => window.removeEventListener("keydown", handleHistoryShortcut);
  });
  useEffect(() => {
    if (!activeTripId) return;
    const state = readPlanner();
    const json = JSON.stringify(state);
    currentJson.current = json;
    if (!ready) return;
    // An undo during a slow write must still save the restored version after it.
    if (!queuedWrites.current && json === lastSavedJson.current) {
      setSyncStatus(status => /Saving|Save failed/.test(status) ? "Saved to shared database" : status);
      return;
    }
    setSyncStatus("Saving…");
    const timer = window.setTimeout(() => {
      queuedWrites.current++;
      saveQueue.current = saveQueue.current.catch(() => undefined).then(async () => {
        try {
          // A trip switch can occur while the previous trip is still saving.
          // Wait for that write before deciding whether another one is needed.
          if (json === lastSavedJson.current) {
            if (json === currentJson.current) setSyncStatus("Saved to shared database");
            return;
          }
          const response = await fetch("/api/state", {
            method: "PUT",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ state }),
          });
          if (response.status === 401) return window.location.replace("/");
          if (!response.ok) throw new Error("save failed");
          const result = await response.json();
          lastSavedJson.current = json;
          remoteUpdatedAt.current = result.updatedAt;
          setSyncStatus(currentJson.current === json ? "Saved to shared database" : "Saving…");
        } catch {
          setSyncStatus("Save failed — check connection");
        } finally {
          queuedWrites.current--;
        }
      });
    }, 500);
    return () => window.clearTimeout(timer);
  }, [retry, tripName, plans, people, expenses, reservations, decisions, tripLinks, tripNotes, packing, packed, timezone, auditLog, budget, ready, trips, activeTripId]);
  useEffect(() => {
    if (!ready) return;
    const timer = window.setInterval(async () => {
      try {
        const response = await fetch("/api/state", { cache: "no-store" });
        if (response.status === 401) return window.location.replace("/");
        if (!response.ok) throw new Error("Sync failed");
        const result = await response.json();
        setSyncStatus(status => status.startsWith("Offline") ? "Saved to shared database" : status);
        if (!queuedWrites.current && result.updatedAt > remoteUpdatedAt.current && currentJson.current === lastSavedJson.current) {
          const planner = normalizePlannerState(result.state);
          const incoming = JSON.stringify(planner);
          remoteUpdatedAt.current = result.updatedAt;
          if (incoming === lastSavedJson.current) return;
          clearPendingHistory();
          historyPast.current = [];
          historyFuture.current = [];
          historyApplying.current = false;
          setHistoryStatus({ undo: false, redo: false });
          lastSavedJson.current = currentJson.current = historyCurrent.current = incoming;
          applyRemote(planner);
          setSyncStatus("Updated from shared database");
        }
      } catch {
        if (currentJson.current === lastSavedJson.current) setSyncStatus("Offline — reconnecting…");
      }
    }, 4000);
    return () => window.clearInterval(timer);
  }, [ready]);
  useEffect(() => {
    if (toast) {
      const t = setTimeout(() => setToast(""), toast.endsWith(" removed") ? 6000 : 2400);
      return () => clearTimeout(t);
    }
  }, [toast]);
  const spent = expenses.reduce((s, e) => s + (e.amount ?? 0), 0),
    accounts = useMemo(() => ledger(people, expenses), [people, expenses]),
    nav = ["Overview", "Itinerary", "Expenses", "Packing", "Notes", "Mia Budget", "Audit Log"];
  const flights = reservations.filter(item => item.kind === "Flight");
  const hotels = reservations.filter(item => item.kind === "Hotel");
  const [renameId, setRenameId] = useState("");
  const renameTarget = trips.find(trip => trip.id === renameId);
  const [auditSearch, setAuditSearch] = useState({ trip: "", text: "" });
  const auditQuery = auditSearch.trip === activeTripId ? auditSearch.text : "";
  const todayKey = now ? zonedDateKey(now, timezone) : "";
  const searchText = query.trim().toLowerCase();
  const visiblePlans = searchText ? plans.filter((item) => `${item.title} ${item.place} ${item.notes || ""} ${item.type} ${item.date} ${item.time}`.toLowerCase().includes(searchText)) : plans;
  const visibleReservations = searchText ? reservations.filter((item) => `${item.title} ${item.location} ${item.notes || ""} ${item.kind} ${item.flightNumber || ""} ${item.confirmation} ${item.date} ${item.time}`.toLowerCase().includes(searchText)) : reservations;
  const allAgendaEntries = chronological([
    ...plans.map((item) => ({ source: "plan" as const, item, date: item.date, time: item.time, kind: item.type, title: item.title, location: (item.place || "").replaceAll("\n", " · ") })),
    ...reservations.map((item) => ({ source: "reservation" as const, item, date: item.date, time: item.time, kind: item.kind, title: item.title, location: (item.location || "").replaceAll("\n", " · ") })),
  ]);
  const upcomingAgendaEntries = allAgendaEntries.filter(entry => entry.date > todayKey);
  const pastEntries = allAgendaEntries.filter(entry => entry.date < todayKey);
  const overviewTimeline = (upcomingAgendaEntries.length ? upcomingAgendaEntries : pastEntries.slice(-6)).slice(0, 6);
  const overviewShowsHistory = !upcomingAgendaEntries.length && pastEntries.length > 0;
  const flightBookings = chronological(flights);
  const hotelBookings = chronological(hotels);
  const otherBookings = chronological(reservations.filter((item) => item.kind !== "Flight" && item.kind !== "Hotel"));
  const tripDates = itineraryDates([...plans.map((item) => item.date), ...reservations.map((item) => item.date)]);
  const agendaDates = searchText ? Array.from(new Set([...visiblePlans.map((item) => item.date), ...visibleReservations.map((item) => item.date)]))
    .filter(Boolean)
    .sort() : tripDates;
  const zonedTimeParts = now
    ? Object.fromEntries(
        new Intl.DateTimeFormat("en-US", {
          timeZone: timezone,
          hour: "numeric",
          minute: "2-digit",
          hour12: false,
        })
          .formatToParts(now)
          .map((part) => [part.type, part.value]),
      )
    : null;
  const currentMinutes = zonedTimeParts
    ? (Number(zonedTimeParts.hour) % 24) * 60 + Number(zonedTimeParts.minute)
    : -1;
  const todayAgendaEntries = allAgendaEntries.filter((entry) => entry.date === todayKey);
  const nextTodayEntry = todayAgendaEntries.find(entry => minutesFromTime(entry.time) < 1440 &&
    minutesFromTime(entry.time) > currentMinutes && !(entry.source === "plan" && entry.item.hoursPending));
  const timezoneLabel = timezones.find(([value]) => value === timezone)?.[1] || timezone;
  const liveDate = now
    ? new Intl.DateTimeFormat("en-US", {
        timeZone: timezone,
        weekday: "long",
        month: "long",
        day: "numeric",
      }).format(now)
    : "Loading today…";
  const liveTime = now
    ? new Intl.DateTimeFormat("en-US", {
        timeZone: timezone,
        hour: "numeric",
        minute: "2-digit",
      }).format(now)
    : "--:--";
  const modalTitle = modal ? {
    plan: editing ? "Edit itinerary item" : "Add to the itinerary",
    person: "Travelers",
    expense: editing?.type === "expense" ? "Edit expense" : "Add an expense",
    reservation: "Add a booking",
    link: editing?.type === "link" ? "Edit link" : "Add a link",
    packing: editing?.type === "packing" ? "Edit packing item" : "Add packing items",
    "rename-trip": "Rename trip",
    trip: "Create a new trip",
  }[modal] : "";
  const pname = (id: number) =>
    id === 0 ? "Unassigned" : people.find((p) => p.id === id)?.name || "Unknown";
  function rememberAgendaDate(date: string) {
    setPlanDefaultDate(date);
    try { window.localStorage.setItem(`miaki-agenda-date:${activeTripId}`, date); } catch { /* Keep the form usable when storage is disabled. */ }
  }
  function logActivity(category: AuditEntry["category"], action: string, detail: string) {
    const entry: AuditEntry = { id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, at: Date.now(), category, action, detail, actor: "Shared user" };
    setAuditLog((items) => [entry, ...items].slice(0, 250));
  }
  function openPlanModal(date?: string) {
    let saved = "";
    try { saved = window.localStorage.getItem(`miaki-agenda-date:${activeTripId}`) || ""; } catch { /* Optional browser preference. */ }
    const rememberedDate = date || (tripDates.includes(saved) ? saved : tripDates.includes(todayKey) ? todayKey : tripDates[0] || todayKey);
    setEditing(null);
    rememberAgendaDate(rememberedDate);
    setEntryKind("Activity");
    setModal("plan");
  }
  function editItinerary(item: Plan | Reservation, type: "plan" | "reservation") {
    setEditing(type === "plan" ? { type, item: item as Plan } : { type, item: item as Reservation });
    rememberAgendaDate(item.date);
    setEntryKind(type === "plan" ? (item as Plan).type : (item as Reservation).kind);
    setModal("plan");
  }
  function deleteEditingItinerary() {
    if (editing?.type === "plan") {
      logActivity("Itinerary", "Deleted", editing.item.title);
      setPlans((items) => items.filter((item) => item.id !== editing.item.id));
    } else if (editing?.type === "reservation") {
      logActivity("Itinerary", "Deleted", editing.item.title);
      setReservations((items) => items.filter((item) => item.id !== editing.item.id));
    }
    closeModal();
    announceRemoval("Itinerary item removed");
  }
  function addPlan(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const kind = String(f.get("kind") || "Activity") as Plan["type"] | Reservation["kind"];
    const isPlanKind = kind === "Activity" || kind === "Travel" || kind === "Food";
    if (!editing) {
      setSearchOpen(false);
      setQuery("");
    }
    const chosenDate = String(f.get("date")) || planDefaultDate || todayKey;
    rememberAgendaDate(chosenDate);
    const editedId = editing?.type === "plan" || editing?.type === "reservation" ? editing.item.id : Date.now();
    const location = f.getAll("location").map(value => String(value).trim()).filter(Boolean).join("\n");
    if (!isPlanKind) {
      const next: Reservation = {
        id: editedId, kind, title: String(f.get("title")), date: chosenDate,
        notes: String(f.get("notes") || "").trim(),
        time: normalizeTime(String(f.get("time") || "")), arrivalTime: normalizeTime(String(f.get("arrivalTime") || "")),
        location, confirmation: String(f.get("confirmation") || "").trim(),
        flightNumber: String(f.get("flightNumber") || "").trim(),
      };
      setPlans((items) => editing?.type === "plan" ? items.filter((item) => item.id !== editedId) : items);
      setReservations((items) => editing?.type === "reservation" ? items.map((item) => item.id === editedId ? next : item) : [...items, next]);
      logActivity("Itinerary", editing ? "Updated" : "Added", `${next.title} · ${kind}`);
      closeModal();
      setToast(editing ? `${kind} updated` : `${kind} added to the itinerary`);
      return;
    }
    const next: Plan = {
          id: editedId,
          date: chosenDate,
          title: String(f.get("title")),
          place: location,
          mapUrl: editing?.type === "plan" && editing.item.place?.split("\n")[0] === location.split("\n")[0] ? editing.item.mapUrl : undefined,
      time: normalizeTime(String(f.get("time") || "")),
          type: kind as Plan["type"],
          endTime: normalizeTime(String(f.get("endTime") || "")),
          notes: String(f.get("notes") || "").trim(),
          hoursPending: f.get("hoursPending") === "on",
          done: editing?.type === "plan" ? editing.item.done : false,
        };
    setReservations((items) => editing?.type === "reservation" ? items.filter((item) => item.id !== editedId) : items);
    setPlans((items) => chronological(editing?.type === "plan" ? items.map((item) => item.id === editedId ? next : item) : [...items, next]));
    logActivity("Itinerary", editing ? "Updated" : "Added", `${next.title} · ${next.type}`);
    closeModal();
    setToast(editing ? "Itinerary item updated" : "Plan added");
  }
  function addExpense(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget),
      splitWith = f.getAll("splitWith").map(Number);
    if (!splitWith.length) {
      setToast("Choose at least one person");
      return;
    }
    const next: Expense = {
        id: editing?.type === "expense" ? editing.item.id : Date.now(),
        name: String(f.get("name")).trim(),
        category: String(f.get("category")),
        amount: f.get("amount") ? Number(f.get("amount")) : null,
        paidBy: Number(f.get("paidBy")),
        splitWith,
        date: editing?.type === "expense" ? editing.item.date : zonedDateKey(new Date(), timezone),
        notes: String(f.get("notes") || "").trim(),
      };
    if (editing?.type !== "expense") {
      setQuery("");
      setExpenseFilter("");
      setSearchOpen(false);
    }
    setExpenses((v) => editing?.type === "expense" ? v.map((item) => item.id === next.id ? next : item) : [next, ...v]);
    logActivity("Expense", editing?.type === "expense" ? "Updated" : "Added", `${next.name} · ${next.amount == null ? "Amount pending" : cash(next.amount)}`);
    closeModal();
    setToast(editing?.type === "expense" ? "Expense updated" : "Expense added");
  }
  function addReservation(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setReservations((items) => [
      ...items,
      {
        id: Date.now(),
        kind: String(f.get("kind")) as Reservation["kind"],
        title: String(f.get("title")),
        date: String(f.get("date")),
        time: normalizeTime(String(f.get("time"))),
        confirmation: String(f.get("confirmation")),
        location: String(f.get("location")),
        flightNumber: String(f.get("flightNumber") || "").trim(),
        arrivalTime: normalizeTime(String(f.get("arrivalTime") || "")),
      },
    ]);
    logActivity("Itinerary", "Added", String(f.get("title")));
    closeModal();
    setToast("Reservation saved");
  }
  function addLink(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const label = String(f.get("label")).trim();
    const url = String(f.get("url")).trim();
    if (!label || !url || !/^https?:\/\//i.test(url)) return setToast("Enter a link starting with https:// or http://");
    setTripLinks((items) => editing?.type === "link" ? items.map((item) => item.id === editing.item.id ? { ...item, label, url } : item) : [...items, { id: Date.now(), label, url }]);
    closeModal();
    setToast("Link saved");
  }
  function addPackingItem(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const lines = packingLines(String(f.get("item") || ""));
    const ownerId = Number(f.get("ownerId"));
    if (!lines.length) return setToast("Enter an item name");
    if (editing?.type === "packing") {
      setPacking(items => items.map(entry => entry.id === editing.item.id ? { ...entry, text: lines[0], ownerId } : entry));
      logActivity("Packing", "Updated", lines[0]);
      setToast("Packing item updated");
    } else {
      const batch = lines.map(text => ({ id: crypto.randomUUID(), text, ownerId }));
      setPacking(items => [...items, ...batch]);
      if (packFilter === "Packed") setPackFilter("All");
      logActivity("Packing", "Added", lines.join(", "));
      setToast(lines.length === 1 ? "Packing item added" : `${lines.length} items added`);
    }
    setQuery("");
    setSearchOpen(false);
    closeModal();
  }
  function switchTrip(id: string) {
    if (id === activeTripId) return;
    const nextTrip = trips.find((trip) => trip.id === id);
    if (!nextTrip) return;
    commitPendingHistory();
    setTrips(currentPlannerState().trips);
    loadTrip(nextTrip);
    navigate("Overview");
    setToast(`Switched to ${nextTrip.tripName}`);
  }
  function addTrip(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const name = String(new FormData(e.currentTarget).get("name")).trim();
    if (!name) return;
    const id = `trip-${Date.now()}`;
    const newTrip: TripRecord = {
      id, createdAt: Date.now(), tripName: name, plans: [], people: defaultPair().map(p => people.find(existing => (existing.account ?? existing.name) === p.name) ?? p), expenses: [],
      reservations: [], decisions: [], tripLinks: [], tripNotes: "", packing: [], packed: [], timezone, auditLog: [],
    };
    setTrips([...currentPlannerState().trips, newTrip]);
    loadTrip(newTrip);
    closeModal();
    navigate("Overview");
    setToast(`${name} is ready to plan`);
  }
  function downloadTripBackup() {
    const backup = { version: 1, exportedAt: new Date().toISOString(), tripName, timezone, people, plans, reservations, expenses, packing, packed, decisions, tripLinks, tripNotes };
    const url = URL.createObjectURL(new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `${tripName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "miaki-trip"}-backup.json`;
    link.click();
    URL.revokeObjectURL(url);
    setToast("Trip backup downloaded");
  }
  const navIcons = [Compass, CalendarDays, BadgeDollarSign, Luggage, NotebookPen, WalletCards, ClipboardList];

  const pendingCount = expenses.filter(e => e.amount == null).length;
  const expenseCategories = Array.from(new Set(expenses.map(e => e.category).filter(Boolean))).sort();
  const expenseFilter = selectedExpenseFilter === "pending" || expenseCategories.includes(selectedExpenseFilter) ? selectedExpenseFilter : "";
  function subtotal(items: Expense[]) {
    if (items.length && items.every(e => e.amount == null)) return "Pending";
    return cash(items.reduce((sum, e) => sum + (e.amount ?? 0), 0));
  }
  const matchedExpenses = expenses.filter(e =>
    (!expenseFilter || (expenseFilter === "pending" ? e.amount == null : e.category === expenseFilter)) &&
    (!searchText || [e.name, e.category, pname(e.paidBy), e.notes, e.amount == null ? "Pending" : cash(e.amount), e.amount].join(" ").toLowerCase().includes(searchText))
  );
  function exportExpenses() {
    const url = URL.createObjectURL(new Blob(["\uFEFF", expenseCsv(expenses, pname)], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = tripName.replace(/[^a-z0-9]+/gi, "-") + "-expenses.csv";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  const searchLabel = tab === "Audit Log" ? "Search audit log"
    : tab === "Expenses" ? "Search expenses"
    : tab === "Packing" ? "Search packing list"
    : tab === "Notes" ? "Search notes" : "Search itinerary and bookings";
  const showSearch = searchOpen || Boolean(tab === "Audit Log" ? auditQuery : query);
  const sidebarSettings = (menuId: string, openTravelers: () => void) => (
    <div className="sidebar-settings">
      <div className="timezone-picker">
        <span>{liveTime}</span>
        <button type="button" className="zone-trigger" aria-label={`Trip timezone, ${timezoneLabel}`} popoverTarget={menuId}>
          <span>{timezoneLabel}</span><ChevronDown size={16} aria-hidden="true" />
        </button>
        <div id={menuId} popover="auto" className="zone-options" role="group" aria-label="Choose time zone"
          onBeforeToggle={event => {
            if (event.newState !== "open") return;
            const menu = event.currentTarget;
            const rect = menu.previousElementSibling!.getBoundingClientRect();
            const width = Math.min(Math.max(rect.width, 176), window.innerWidth - 16);
            Object.assign(menu.style, {
              width: width + "px",
              left: Math.max(8, Math.min(rect.left, window.innerWidth - width - 8)) + "px",
              bottom: window.innerHeight - rect.top + 6 + "px",
              maxHeight: Math.max(0, rect.top - 14) + "px",
            });
          }}>
          {timezones.map(([value, label]) => (
            <button type="button" key={value} aria-pressed={timezone === value}
              onClick={event => {
                const menu = event.currentTarget.parentElement!;
                menu.hidePopover();
                (menu.previousElementSibling as HTMLButtonElement).focus();
                setTimezone(value);
              }}>
              {label}{timezone === value && <Check size={16} aria-hidden="true" />}
            </button>
          ))}
        </div>
      </div>
  <button type="button" className="soft" aria-label="Manage travelers" title="Manage travelers" onClick={openTravelers}>
    <Users size={17} aria-hidden="true" /><span>Travelers</span>
  </button>
</div>
  );

  if (!ready) return <main className="planner-loading" role="status">
    <Plane size={28} aria-hidden="true" />
    {syncStatus === "Connecting…" ? "Opening Miaki…" : <>Couldn’t load your trips.<button onClick={() => window.location.reload()}>Try again</button></>}
  </main>;

  return (
    <main style={{
      "--sidebar-expanded-width": `${sidebarWidths.expanded}rem`,
      "--sidebar-collapsed-width": `${sidebarWidths.collapsed}rem`,
    } as CSSProperties} className={`shell ${sidebarOpen ? "sidebar-open" : "sidebar-closed"}${tab === "Mia Budget" ? " budget-workspace" : ""}`}>
      {!modal && <a className="skip-navigation" href="#planner-workspace">Skip to planner</a>}
      <aside inert={!!modal} id="planner-sidebar" ref={sidebarRef}
        data-sidebar-dragging={sidebarDrag.dragging || undefined}
        style={sidebarDrag.dragging && sidebarDrag.dimensions ? {
          "--sidebar-preview-width": `${(sidebarOpen ? sidebarDrag.dimensions.expandedWidth : sidebarDrag.dimensions.collapsedWidth) + sidebarDrag.offset}px`,
        } as CSSProperties : undefined}>
        <button type="button" className="brand" aria-label="Miaki home" onClick={() => navigate("Overview")}>
          <i aria-label="Airplane"><Plane size={21} strokeWidth={2.2} /></i>
          <span><b>Miaki</b></span>
        </button>
        <nav aria-label="Planner pages">
          {nav.map((n, i) => {
            const Icon = navIcons[i];
            return (
            <button
              className={tab === n ? "active" : ""}
              key={n}
              aria-label={n}
              title={sidebarOpen ? undefined : n}
              aria-current={tab === n ? "page" : undefined}
              onClick={() => navigate(n)}
            >
              <span><Icon aria-hidden="true" /></span>
              <span className="sidebar-label">{n}</span>
            </button>
            );
          })}
        </nav>
        <section className="trip-switcher" hidden>
          <div className="trip-switcher-head">
            <small>MY TRIPS</small>
            <button aria-label="Create a new trip" onClick={() => setModal("trip")}><CirclePlus size={17} /></button>
          </div>
          <div className="trip-tabs">
            {trips.map((trip) => (
              <button className={trip.id === activeTripId ? "active" : ""} key={trip.id} onClick={() => switchTrip(trip.id)}>
                <span>{trip.tripName.slice(0, 1).toUpperCase()}</span>
                <div><b>{trip.id === activeTripId ? tripName : trip.tripName}</b><small>{trip.id === activeTripId ? people.length : trip.people.length} travelers · {trip.id === activeTripId ? plans.length + reservations.length : trip.plans.length + trip.reservations.length} itinerary items</small></div>
              </button>
            ))}
          </div>
          <div className="trip-switcher-actions">
            <div className="avatar-row">{people.slice(0, 5).map((p) => <Avatar key={p.id} p={p} />)}</div>
          </div>
        </section>
        {sidebarSettings("desktop-zones", () => setModal("person"))}
        <button
          {...sidebarDrag.handleProps}
          type="button"
          className="sidebar-edge"
          aria-label={sidebarOpen ? "Drag left or click to collapse sidebar" : "Drag right or click to expand sidebar"}
          aria-expanded={sidebarOpen}
          aria-controls="planner-sidebar"
        />
      </aside>
      <section id="planner-workspace" className="workspace" tabIndex={-1} aria-label={tab} inert={!!modal}>
        <header data-search={showSearch} data-page={tab}>
          <button className="sidebar-toggle" aria-label={sidebarOpen ? "Collapse sidebar" : "Expand sidebar"} title={sidebarOpen ? "Collapse sidebar" : "Expand sidebar"} aria-expanded={sidebarOpen} aria-controls="planner-sidebar" onClick={() => setSidebarOpen((open) => !open)}><PanelLeft size={20} aria-hidden="true"/></button>
          {tab === "Mia Budget" && <h1 className="phone-budget-title"><WalletCards size={22} aria-hidden="true" /> Mia’s budget</h1>}
          {tab !== "Mia Budget" && <div className="trip-context">
            <details className="trip-menu" ref={tripMenu}>
              <summary aria-label="Select trip"><Plane className="phone-plane" size={23} aria-hidden="true" /><span>{tripName}</span><ChevronDown size={17} aria-hidden="true" /></summary>
              <div className="trip-menu-panel">
                {trips.map(trip => {
                  const current = trip.id === activeTripId;
                  const label = current ? tripName : trip.tripName;
                  return <div key={trip.id} className={current ? "trip-choice selected" : "trip-choice"}>
                    <button type="button" aria-current={current || undefined} onClick={() => { closeTripMenu(); switchTrip(trip.id); }}>
                      <span>{label}</span>{current && <Check size={16} aria-hidden="true"/>}
                    </button>
                    <button type="button" className="trip-pencil" aria-label={`Rename ${label}`} title="Rename trip"
                      onClick={() => { closeTripMenu(); setRenameId(trip.id); setModal("rename-trip"); }}>
                      <Pencil size={15} aria-hidden="true"/>
                    </button>
                  </div>;
                })}
                <div className="trip-menu-actions"><button onClick={() => { closeTripMenu(); setModal("trip"); }}><CirclePlus size={17}/> Create trip</button></div>
              </div>
            </details>
          </div>}
          {tab !== "Mia Budget" && <button type="button" className="phone-search" ref={searchToggle}
            aria-label={showSearch ? "Close search" : searchLabel} aria-expanded={showSearch} aria-controls="planner-search"
            onClick={() => showSearch ? closeSearch() : setSearchOpen(true)}>
            {showSearch ? <X size={22} /> : <Search size={21} />}
          </button>}
          <label className="search">
            <Search size={18} aria-hidden="true" />
            <input
              type="search"
              id="planner-search"
              name="search"
              autoComplete="off"
              ref={searchInput}
              enterKeyHint="search"
              onKeyDown={event => {
                if (event.key === "Escape" && showSearch) {
                  event.preventDefault();
                  closeSearch();
                }
                if (event.key === "Enter" && !event.nativeEvent.isComposing) event.currentTarget.blur();
              }}
              aria-label={searchLabel}
              value={tab === "Audit Log" ? auditQuery : query}
              onChange={(e) => {
                if (tab !== "Mia Budget") {
                  window.scrollTo({ top: 0, behavior: "instant" });
                  itineraryBoard.current?.scrollTo({ left: 0, behavior: "instant" });
                }
                if (tab === "Audit Log") return setAuditSearch({trip: activeTripId, text: e.target.value});
                setQuery(e.target.value);
                if (tab === "Overview" && e.target.value.trim()) setTab("Itinerary");
              }}
              aria-keyshortcuts="Meta+k Control+k"
              placeholder={tab === "Audit Log" ? "Search changes, people, or dates…" : ["Overview", "Itinerary"].includes(tab) ? "Search plans and places…" : searchLabel + "…"}
            />
            {!showSearch && <kbd aria-hidden="true">{/Mac|iPhone|iPad/.test(navigator.platform) ? "⌘" : "Ctrl"} K</kbd>}
          </label>
          <div className="history-controls" role="group" aria-label="Change history">
            <button type="button" onClick={undoChange} disabled={!historyStatus.undo} aria-label="Undo last change" title="Undo (Ctrl/Cmd+Z)">
              <Undo2 size={17} />
            </button>
            <button type="button" onClick={redoChange} disabled={!historyStatus.redo} aria-label="Redo last change" title="Redo (Ctrl/Cmd+Shift+Z or Ctrl+Y)">
              <Redo2 size={17} />
            </button>
          </div>
          {(tab === "Overview" || tab === "Itinerary") && <button className="primary" aria-label="Add itinerary item" title="Add itinerary item" onClick={() => openPlanModal()}>
            <Plus size={20} aria-hidden="true" /><Plus className="phone-plus" size={23} aria-hidden="true" />
          </button>}
        </header>
        {/unavailable|failed|error|not saved|offline/i.test(syncStatus) && <div className="sync-warning" role="status">
          <AlertTriangle size={17} aria-hidden="true" /> {syncStatus}
          {syncStatus.startsWith("Save failed") && <button onClick={() => setRetry(value => value + 1)}>Retry</button>}
        </div>}
        {tab === "Overview" && (
          <div className="page overview-dashboard">
            <section className="trip-overview" aria-label="Trip shortcuts">
              <div className="trip-skyline">
                <h1>{tripRange(tripDates)}</h1>
                <span>{tripDates.length > 0 && `${tripTiming(tripDates, todayKey)} · `}{people.length} {people.length === 1 ? "traveler" : "travelers"}</span>
              </div>
              <div className="dashboard-shortcuts">
                {[
                  { label: "Itinerary", icon: CalendarDays, compact: allAgendaEntries.length + (allAgendaEntries.length === 1 ? " item" : " items"), detail: `${plans.length + reservations.length} scheduled items` },
                  { label: "Expenses", icon: BadgeDollarSign, compact: cash(spent), detail: `${cash(spent)} spent · ${expenses.length} purchases` },
                  { label: "Packing", icon: Luggage, compact: packed.length + " of " + packing.length, detail: `${packed.length} of ${packing.length} packed` },
                ].map(({ label, icon: Icon, detail, compact }) => (
                  <button type="button" key={label} className="dashboard-shortcut" onClick={() => navigate(label)}>
                    <Icon size={19} aria-hidden="true" />
                    <span><b>{label}</b><small>{detail}</small></span>
                    <strong className="shortcut-value">{compact}</strong>
                    <ArrowRight size={15} aria-hidden="true" />
                  </button>
                ))}
              </div>
            </section>
            <div className="dashboard-columns">
              {(overviewTimeline.length > 0 || !todayAgendaEntries.length) && <section className="dashboard-panel" aria-labelledby="dashboard-schedule-heading">
                <header className="dashboard-panel-header">
                  <h2 id="dashboard-schedule-heading">{overviewShowsHistory ? "Recent itinerary" : "Trip schedule"}</h2>
                  <button type="button" className="dashboard-action" onClick={() => navigate("Itinerary")}>Full itinerary <ArrowRight size={15} aria-hidden="true" /></button>
                </header>
                {overviewTimeline.length ? (
                  <ul className="dashboard-list">
                    {overviewTimeline.map((entry) => {
                      const flightNumber = entry.source === "reservation" ? entry.item.flightNumber : "";
                      const arrivalTime = entry.source === "reservation" ? entry.item.arrivalTime : "";
                      return (
                        <li key={`${entry.source}-${entry.item.id}`}>
                          <button type="button" className="dashboard-entry" data-today={entry.date === todayKey} onClick={() => {
                            if (flightNumber) {
                              window.open(flightStatusUrl(flightNumber), "_blank", "noopener,noreferrer");
                            } else {
                              openDay(entry.date);
                            }
                          }}>
                            <span className="dashboard-date">
                              {entry.date === todayKey && <span className="today-label">Today</span>}
                              <time dateTime={entry.date}>{shortDate(entry.date).split(" ").map((part, i) => <span key={i}>{i ? " " : ""}{part}</span>)}</time>
                            </span>
                            <span className="dashboard-entry-copy">
                              <b>{entry.title}</b>
                              <small>{entry.source === "plan" && entry.item.hoursPending ? "Hours pending" : friendlyTime(entry.time)}{arrivalTime ? ` → ${friendlyTime(arrivalTime)}` : ""}{entry.location ? ` · ${entry.location}` : ""}</small>
                            </span>
                            <span className="dashboard-entry-end">
                              <span className={flightNumber ? "flight-code" : undefined}>{flightNumber || entry.kind}</span>
                              {flightNumber ? <ExternalLink size={14} aria-hidden="true" /> : <ArrowRight size={14} aria-hidden="true" />}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <button className="dashboard-action first-plan" onClick={() => openPlanModal()}><Plus size={16}/> Add your first plan</button>
                )}
              </section>}
              <div className="dashboard-aside">
                {todayAgendaEntries.length > 0 && <section className="dashboard-panel" aria-labelledby="dashboard-today-heading">
                  <header className="dashboard-panel-header">
                    <h2 id="dashboard-today-heading">Today</h2>
                    <span className="dashboard-date">{liveDate}</span>
                  </header>
                  {(
                    <ul className="dashboard-list">
                      {todayAgendaEntries.map((entry) => (
                        <li key={`today-${entry.source}-${entry.item.id}`}>
                          <button type="button" className="dashboard-entry dashboard-entry-today" data-today="true" onClick={() => {
                            openDay(entry.date);
                          }}>
                            <span className="dashboard-date">{entry.source === "plan" && entry.item.hoursPending ? "Hours pending" : friendlyTime(entry.time)}</span>
                            <span className="dashboard-entry-copy">
                              <b>{entry.title}</b>
                              {entry.location || entry === nextTodayEntry ? (
                                <small>{entry === nextTodayEntry && <strong>Up next</strong>}{entry.location && entry === nextTodayEntry ? " · " : ""}{entry.location}</small>
                              ) : null}
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>}
                <section className="dashboard-panel dashboard-balance" aria-labelledby="dashboard-balance-heading">
                  <header className="dashboard-panel-header">
                    <h2 id="dashboard-balance-heading">Group balance</h2>
                    <button type="button" className="dashboard-action" onClick={() => navigate("Expenses")}>Expenses <ArrowRight size={15} aria-hidden="true" /></button>
                  </header>
                  {accounts.payments.length ? (
                    <div className="dashboard-balance-rows">
                      {accounts.payments.slice(0, 3).map((s) => <SettlementRow key={`${s.from.id}-${s.to.id}`} s={s} />)}
                    </div>
                  ) : (
                    <p className="dashboard-empty">{pendingCount ? "No balance on recorded amounts." : "Everyone is settled up."}</p>
                  )}
                  {pendingCount > 0 && <button className="dashboard-action pending-link" onClick={() => { navigate("Expenses"); setExpenseFilter("pending"); }}>
                    {pendingCount} {pendingCount === 1 ? "amount" : "amounts"} pending <ArrowRight size={15} />
                  </button>}
                </section>
                <section className="dashboard-panel quick-resources">
                  <header className="dashboard-panel-header">
                    <h2>Quick links</h2>
                    <button className="dashboard-action" onClick={() => setModal("link")}><Plus size={16}/> Add link</button>
                  </header>
                  {tripLinks.map(link => <a key={link.id} href={/^https?:\/\//i.test(link.url) ? link.url : undefined} target="_blank" rel="noopener noreferrer">{link.label}<ExternalLink size={15} /></a>)}
                  <button onClick={() => navigate("Notes")}><NotebookPen size={16}/> Trip notes <ArrowRight size={15}/></button>
                </section>
              </div>
            </div>
            <section className="dashboard-panel dashboard-bookings" aria-labelledby="dashboard-bookings-heading">
              <header className="dashboard-panel-header">
                <h2 id="dashboard-bookings-heading">Bookings</h2>
                <button type="button" className="dashboard-action" onClick={() => { openPlanModal(); setEntryKind("Flight"); }}><CirclePlus size={16} aria-hidden="true" /> Add booking</button>
              </header>
              <div className="dashboard-booking-groups">
                {[
                  { title: "Flights", icon: Plane, items: flightBookings },
                  { title: "Hotels & stays", icon: HotelIcon, items: hotelBookings },
                  { title: "Tickets & other", icon: Tickets, items: otherBookings },
                ].map(({ title, icon: Icon, items }) => (
                  <section className="dashboard-booking-group" key={title}>
                    <h3><Icon size={17} aria-hidden="true" /> {title} <span>{items.length}</span></h3>
                    {items.length ? (
                      <ul className="dashboard-list">
                        {[...items.filter(item => item.date >= todayKey), ...items.filter(item => item.date < todayKey).reverse()].slice(0, 3).map((item) => (
                          <li key={item.id}>
                            <button type="button" className="dashboard-entry dashboard-booking" data-today={item.date === todayKey} onClick={() => {
                              if (item.flightNumber) {
                                window.open(flightStatusUrl(item.flightNumber), "_blank", "noopener,noreferrer");
                              } else {
                                openDay(item.date);
                              }
                            }}>
                              <span className="dashboard-entry-copy">
                                <b>{item.title}</b>
                                <small>{item.date === todayKey && <span className="today-label">Today · </span>}{shortDate(item.date)} · {friendlyTime(item.time)}{item.arrivalTime ? ` → ${friendlyTime(item.arrivalTime)}` : ""}{item.location ? ` · ${item.location}` : ""}</small>
                              </span>
                              {item.flightNumber && <span className="dashboard-entry-end">{item.flightNumber}<ExternalLink size={13} aria-hidden="true" /></span>}
                            </button>
                          </li>
                        ))}
                      </ul>
                    ) : <p className="dashboard-empty">None added yet.</p>}
                    {items.length > 3 && <button type="button" className="dashboard-action dashboard-booking-more" onClick={() => navigate("Itinerary")}>View {items.length - 3} more <ArrowRight size={14} aria-hidden="true" /></button>}
                  </section>
                ))}
              </div>
            </section>
          </div>
        )}
        {tab === "Itinerary" && (
          <div className="page unified-itinerary">
            <section className="agenda-summary">
              {[[tripDates.length, "day"], [plans.length, "plan"], [flights.length, "flight"], [hotels.length, "hotel"]].map(([count, label]) => (
                <div key={label}><b>{count}</b><span>{label}{count !== 1 && "s"}</span></div>
              ))}
              <button onClick={() => openPlanModal()}><Plus size={16} /> Add itinerary item</button>
            </section>
            <div className="itinerary-view-toolbar">
              <div className="itinerary-view-switch" role="group" aria-label="Itinerary view">
                <button aria-label="List" title="List" aria-pressed={itineraryLayout === "list"} onClick={() => switchLayout("list")}><List size={16} aria-hidden="true"/> <span>List</span></button>
                <button aria-label="Horizontal" title="Horizontal" aria-pressed={itineraryLayout === "horizontal"} onClick={() => switchLayout("horizontal")}><Columns3 size={16} aria-hidden="true"/> <span>Horizontal</span></button>
              </div>
              <DayPicker dates={agendaDates} today={todayKey} onJump={jumpToDay} />
              {itineraryLayout === "horizontal" && agendaDates.length > 0 && <div className="itinerary-board-controls">

                <button aria-label="Scroll to earlier days" onClick={() => itineraryBoard.current?.scrollBy({ left: -340, behavior: "instant" })}><ArrowLeft size={18} aria-hidden="true"/></button>
                <button aria-label="Scroll to later days" onClick={() => itineraryBoard.current?.scrollBy({ left: 340, behavior: "instant" })}><ArrowRight size={18} aria-hidden="true"/></button>
              </div>}
            </div>
            {searchText && <div className="result-line" role="status">
              <span>{visiblePlans.length + visibleReservations.length} matching {(visiblePlans.length + visibleReservations.length) === 1 ? "item" : "items"}</span>
              <button onClick={closeSearch}>Clear search</button>
            </div>}
            <div ref={itineraryBoard} className={`unified-days ${itineraryLayout === "horizontal" && agendaDates.length ? "itinerary-board" : ""}`} role={itineraryLayout === "horizontal" ? "region" : undefined} aria-label={itineraryLayout === "horizontal" ? "Itinerary days, scroll horizontally" : undefined} tabIndex={itineraryLayout === "horizontal" && agendaDates.length ? 0 : undefined}>
              {agendaDates.length ? agendaDates.map((date) => {
                const items = [
                  ...visiblePlans.filter((item) => item.date === date).map((item) => ({ source: "plan" as const, time: item.time, item })),
                  ...visibleReservations.filter((item) => item.date === date).map((item) => ({ source: "reservation" as const, time: item.time, item })),
                ].sort((a, b) => minutesFromTime(a.time) - minutesFromTime(b.time));
                const schedule = [new Date(date + "T12:00").toLocaleDateString("en-US", { dateStyle: "full" }),
                  ...items.map(({ item, source }) => {
                    const when = source === "plan" && item.hoursPending ? "Hours pending" : friendlyTime(item.time);
                    const place = source === "plan" ? item.place : item.location;
                    return [when + " — " + item.title, place].filter(Boolean).join("\n");
                  })].join("\n\n");
                return <section tabIndex={-1} aria-label={date} className={`unified-day ${date === todayKey ? "today" : ""}`} aria-current={date === todayKey ? "date" : undefined} key={date} data-date={date}>
                  <header>
                    <div><b>{new Date(date + "T12:00").getDate()}</b><span>{new Date(date + "T12:00").toLocaleString("en", { month: "short" })}</span></div>
                    <p><strong>{new Date(date + "T12:00").toLocaleString("en", { weekday: "long" })}</strong><small>{new Date(date + "T12:00").toLocaleDateString("en", { month: "long", day: "numeric", year: "numeric" })}</small></p>
                    {date === todayKey && <em>TODAY</em>}
                    {items.length > 0 && <CopyButton label={`Copy schedule for ${date}`} text={schedule} notify={setToast}/>}
                    <button aria-label={`Add itinerary item on ${date}`} onClick={() => openPlanModal(date)}><CirclePlus size={15} /> Add</button>
                  </header>
                  <div className="unified-day-items">
                    {!items.length && <p className="itinerary-open-day">No plans yet. This day is open.</p>}
                    {items.map((entry) => entry.source === "plan" ? (
                      <article className="agenda-item activity" key={`plan-${entry.item.id}`}>
                        <div className="agenda-time"><b>{entry.item.hoursPending ? "Hours pending" : friendlyTime(entry.item.time)}</b>{entry.item.endTime && <small>until {friendlyTime(entry.item.endTime)}{entry.item.time && minutesFromTime(entry.item.endTime) <= minutesFromTime(entry.item.time) ? " (+1 day)" : ""}</small>}</div>
                        <div className="agenda-copy"><h3>{entry.item.title}</h3>{entry.item.place && <p><MapLocation place={entry.item.place} mapUrl={entry.item.mapUrl} /></p>}{entry.item.notes && <p className="itinerary-entry-note">{entry.item.notes}</p>}</div>
                        <span className="agenda-category" data-category={entry.item.type}>{entry.item.type}</span>
                        <button className="edit" aria-label={`Edit ${entry.item.title}`} onClick={() => editItinerary(entry.item, "plan")}><Pencil size={15} /></button>
                      </article>
                    ) : (
                      <article className={`agenda-item booking ${entry.item.kind.toLowerCase()}`} key={`reservation-${entry.item.id}`}>
                        <div className="agenda-time"><b>{friendlyTime(entry.item.time)}</b>{entry.item.arrivalTime && <small>to {friendlyTime(entry.item.arrivalTime)}</small>}</div>
                        <div className="agenda-copy"><h3>{entry.item.title}</h3>{entry.item.location && <p><MapLocation place={entry.item.location} /></p>}{entry.item.flightNumber && <small>Flight <a className="flight-number" href={flightStatusUrl(entry.item.flightNumber)} target="_blank" rel="noreferrer" aria-label={`Open live status for flight ${entry.item.flightNumber}`}>{entry.item.flightNumber} ↗</a></small>}{entry.item.confirmation && <small className="booking-code">Confirmation: <b>{entry.item.confirmation}</b><CopyButton label={`Copy confirmation for ${entry.item.title}`} text={entry.item.confirmation} notify={setToast}/></small>}{entry.item.notes && <p className="itinerary-entry-note">{entry.item.notes}</p>}</div>
                        <span className="agenda-category" data-category={entry.item.kind}>{entry.item.kind}</span>
                        <button className="edit" aria-label={`Edit ${entry.item.title}`} onClick={() => editItinerary(entry.item, "reservation")}><Pencil size={15} /></button>
                      </article>
                    ))}
                  </div>
                </section>;
              }) : <div className="agenda-empty"><Empty text={searchText ? `No itinerary items match “${query.trim()}”.` : "Your itinerary is empty. Add the first activity, flight, hotel, or booking."} />{!searchText && <button className="primary" onClick={() => openPlanModal()}><CirclePlus size={17} /> Add to itinerary</button>}</div>}
            </div>
            <section className="agenda-extras">
              <div className="card notes-card"><Title over="KEEP HANDY" title="Trip notes" /><textarea aria-label="Trip notes" value={tripNotes} onChange={(event) => setTripNotes(event.target.value)} placeholder="Emergency contacts, meetup details, hotel address, reminders…" /></div>
              <div className="card links-card"><Title over="DOCUMENTS & LINKS" title="Quick links" action={<button onClick={() => setModal("link")}><CirclePlus size={16} /> Link</button>} />{tripLinks.length ? tripLinks.map((link) => <div key={link.id}><a href={/^https?:\/\//i.test(link.url) ? link.url : undefined} target="_blank" rel="noreferrer"><i><ExternalLink size={14} /></i><span>{link.label}</span></a><button className="edit" aria-label={`Edit ${link.label}`} onClick={() => { setEditing({ type: "link", item: link }); setModal("link"); }}><Pencil size={14} /></button><button aria-label={`Remove ${link.label}`} onClick={() => { setTripLinks((items) => items.filter((item) => item.id !== link.id)); announceRemoval("Link removed"); }}>×</button></div>) : <Empty text="Save tickets, maps, menus, or shared documents." />}</div>
            </section>
          </div>
        )}
        {tab === "Trip Hub" && (
          <div className="page">
            <Title
              big
              over="EVERY DETAIL, ONE PLACE"
              title="Trip hub"
              sub="Bookings, confirmations, links, and important notes."
              action={
                <button className="primary" onClick={() => setModal("reservation")}>
                  <CirclePlus size={17} /> Reservation
                </button>
              }
            />
            <section className="hub-stats">
              <div><small>BOOKINGS</small><b>{reservations.length}</b><span>saved in one place</span></div>
              <div className={reservations.some((item) => !item.confirmation) ? "attention" : ""}><small>NEEDS ATTENTION</small><b>{reservations.filter((item) => !item.confirmation).length}</b><span>missing confirmations</span></div>
              <div><small>USEFUL LINKS</small><b>{tripLinks.length}</b><span>documents and references</span></div>
            </section>
            <section className="hub-layout">
              <div className="hub-main">
                <section className="card reservations-card">
                  <Title over="BOOKED & READY" title="Bookings" action={<button onClick={() => setModal("reservation")}>＋ Add</button>} />
                  {reservations.length ? chronological(reservations).map((reservation) => (
                    <article className="reservation" data-today={reservation.date === todayKey} key={reservation.id}>
                      <i>{reservation.kind === "Flight" ? <Plane size={18} /> : reservation.kind === "Hotel" ? <HotelIcon size={18} /> : reservation.kind === "Dining" ? <Utensils size={18} /> : reservation.kind === "Tickets" ? <Tickets size={18} /> : <Car size={18} />}</i>
                      <div><small>{reservation.kind} · {reservation.date} · {friendlyTime(reservation.time)}{reservation.arrivalTime ? ` → ${friendlyTime(reservation.arrivalTime)}` : ""}</small><b>{reservation.flightNumber ? <><a className="flight-number" href={flightStatusUrl(reservation.flightNumber)} target="_blank" rel="noreferrer">{reservation.flightNumber} ↗</a> · </> : ""}{reservation.title}</b><span><MapLocation place={reservation.location} /></span></div>
                      <div className={`confirmation ${reservation.confirmation ? "confirmed" : "missing"}`}><small>CONFIRMATION</small><b>{reservation.confirmation || "Add number"}</b></div>
                      <button aria-label={`Remove ${reservation.title}`} onClick={() => setReservations((items) => items.filter((item) => item.id !== reservation.id))}>×</button>
                    </article>
                  )) : <Empty text="Add flights, stays, dining, tickets, or transport." />}
                </section>
              </div>
              <div className="hub-side">
                <section className="card notes-card">
                  <Title over="KEEP HANDY" title="Important notes" />
                  <textarea aria-label="Trip notes" value={tripNotes} onChange={(event) => setTripNotes(event.target.value)} placeholder="Emergency contacts, allergies, accessibility needs, hotel address, meetup rules…" />
                  <small>Saved to the shared planner database.</small>
                </section>
                <section className="card links-card">
                  <Title over="DOCUMENTS & LINKS" title="Quick access" action={<button onClick={() => setModal("link")}><CirclePlus size={16} /> Link</button>} />
                  {tripLinks.length ? tripLinks.map((link) => <div key={link.id}><a href={/^https?:\/\//i.test(link.url) ? link.url : undefined} target="_blank" rel="noreferrer"><i><ExternalLink size={14} /></i><span>{link.label}</span></a><button aria-label={`Remove ${link.label}`} onClick={() => { setTripLinks((items) => items.filter((item) => item.id !== link.id)); announceRemoval("Link removed"); }}>×</button></div>) : <Empty text="Save tickets, maps, menus, or shared documents." />}
                </section>
                <section className="card travel-tools">
                  <Title over="TAKE IT WITH YOU" title="Trip tools" />
                  <button onClick={() => window.print()}><i><Printer size={17} /></i><span><b>Print trip</b><small>Create a clean paper or PDF copy</small></span></button>
                  <button onClick={downloadTripBackup}><i><Download size={17} /></i><span><b>Download backup</b><small>Save all planner data as JSON</small></span></button>
                </section>
              </div>
            </section>
          </div>
        )}
        {tab === "Expenses" && (
          <div className="page expense-page">
            <section className="card spending-summary">
              <div>Total spent <strong>{cash(spent)}</strong></div>
              <div>{accounts.payments.length ? accounts.payments.map(s => (
                <div key={s.from.id + "-" + s.to.id}>{s.from.name} owes {s.to.name} <strong>{cash(s.amount)}</strong></div>
              )) : pendingCount ? "No balance on recorded amounts" : "All settled up"}</div>
              <button className="soft" onClick={() => setModal("expense")}><CirclePlus size={16} /> Add expense</button>
            </section>
            {(expenses.length > 0 || searchText || expenseFilter) && <div className="expense-tools" data-filtered={!!(searchText || expenseFilter)}>
              <Dropdown label="Filter expenses" value={expenseFilter || "all"} onValueChange={value => setExpenseFilter(value === "all" ? "" : value)}
                options={[
                  { value: "all", label: "All expenses" },
                  { value: "pending", label: `Pending (${pendingCount})` },
                  ...expenseCategories.map(category => ({ value: category, label: category }))
                ]} />
              <span role="status">{matchedExpenses.length} {matchedExpenses.length === 1 ? "item" : "items"}
                {(searchText || expenseFilter) && matchedExpenses.some(e => e.amount != null) && <> · {subtotal(matchedExpenses)}</>}
              </span>
              {searchText || expenseFilter
                ? <button onClick={() => { setExpenseFilter(""); closeSearch(); }}>Clear</button>
                : pendingCount > 0 && <button onClick={() => setExpenseFilter("pending")}>{pendingCount} pending</button>}
              <button className="export-csv" aria-label="Export expenses as CSV" title="Export expenses as CSV" onClick={exportExpenses}>
                <Download size={17} aria-hidden="true" /><span>Export CSV</span>
              </button>
            </div>}
            {!matchedExpenses.length && (searchText || expenseFilter) ? <p className="no-matches">No matching expenses.</p> :
            <section className="payer-lists">
              {Array.from(new Set([...people.map(p => p.id), ...expenses.map(e => e.paidBy)])).map(id => {
                const purchases = matchedExpenses.filter(e => e.paidBy === id);
                if (!purchases.length && (searchText || expenseFilter)) return null;
                return (
                <section className="card expenses" key={id}>
                  <h2>Paid by {pname(id)} <strong>{subtotal(purchases)}</strong></h2>
                  {!purchases.length && <p>No purchases yet</p>}
                  {purchases.map(e => (
                    <div className="expense" data-today={e.date === todayKey} key={e.id}>
                      <i>{e.category === "Food" ? <Utensils size={17} /> : (e.category === "Transport" || e.category === "Travel") ? <TrainFront size={17} /> : e.category === "Activities" ? <Tickets size={17} /> : e.category === "Stay" ? <HotelIcon size={17} /> : <ShoppingBag size={17} />}</i>
                      <div>
                        <b>{e.name}</b>{e.date === todayKey && <span className="today-label"> Today</span>}
                        {e.splitWith.length === 1 && <small>For {pname(e.splitWith[0])} only</small>}
                        {e.notes && <em className="expense-note">{e.notes}</em>}
                      </div>
                      {e.amount == null
                        ? <button className="pending-amount" aria-label={`Set amount for ${e.name}`} onClick={() => { setEditing({ type: "expense", item: e }); setModal("expense"); }}>Pending</button>
                        : <strong>{cash(e.amount)}</strong>}
                      <button className="edit" aria-label={`Edit ${e.name}`} onClick={() => { setEditing({ type: "expense", item: e }); setModal("expense"); }}><Pencil size={15} /></button>
                      <button aria-label={`Delete ${e.name}`} onClick={() => {
                        setExpenses(items => items.filter(item => item.id !== e.id));
                        logActivity("Expense", "Deleted", e.name);
                        announceRemoval("Expense removed");
                      }}><Trash2 size={16} aria-hidden="true" /></button>
                    </div>
                  ))}
                </section>
                );
              })}
            </section>}
          </div>
        )}
        {tab === "Packing" && (
          <div className={`page ${packUI.page}`}>
            <div className={packUI.toolbar}>
              <div className={packUI.filters} role="group" aria-label="Filter packing list">
                {["All", "To pack", "Packed"].map(filter => (
                  <button key={filter} aria-pressed={packFilter === filter} onClick={() => setPackFilter(filter)}>
                    {filter} <span>{filter === "All" ? packing.length : filter === "Packed" ? packed.length : packing.length - packed.length}</span>
                  </button>
                ))}
              </div>
              {!!people.length && <button className={packUI.add} aria-label="Add item" onClick={() => setModal("packing")}><Plus size={18} aria-hidden="true" /><span>Add item</span></button>}
            </div>
            {searchText && <div className="result-line"><span>Filtered packing list</span><button onClick={closeSearch}>Clear search</button></div>}
            <section className={packUI.grid}>
              {!people.length && <section className="card packing-no-travelers"><Users size={28} /><h3>Add travelers first</h3><p>Each packing item belongs to someone on this trip.</p><button className="soft" onClick={() => setModal("person")}>Add a traveler</button></section>}
              {[...people.map((person) => ({ id: person.id, name: person.name, person })), ...(packing.some((item) => !people.some((person) => person.id === item.ownerId)) ? [{ id: 0, name: "Unassigned", person: null }] : [])].map((owner) => {
                const items = packing.filter((item) => owner.id === 0 ? !people.some((person) => person.id === item.ownerId) : item.ownerId === owner.id);
                const completed = items.filter((item) => packed.includes(item.id)).length;
                const visible = items.filter(item => (packFilter === "All" || packed.includes(item.id) === (packFilter === "Packed")) &&
                  (!searchText || (owner.name + " " + item.text).toLowerCase().includes(searchText)));
                const percent = items.length ? Math.round(completed / items.length * 100) : 0;
                return (
                  <section className={packUI.list} key={owner.id}>
                    <header>
                      {owner.person ? <Avatar p={owner.person} /> : <Users size={24} />}
                      <div><h2>{owner.name}</h2><span aria-live="polite">{completed} of {items.length} packed</span></div>
                      <strong>{percent}%</strong>
                      <progress aria-label={owner.name + " packing progress"} value={completed} max={items.length || 1} />
                    </header>
                    {visible.map(item => (
                      <div className={packUI.row} key={item.id}>
                        <label>
                          <input type="checkbox" checked={packed.includes(item.id)} onChange={() => setPacked(value => value.includes(item.id) ? value.filter(id => id !== item.id) : [...value, item.id])} />
                          <span>{item.text}</span>
                        </label>
                        <button aria-label={`Edit ${item.text}`} onClick={() => { setEditing({ type: "packing", item }); setModal("packing"); }}><Pencil size={16} /></button>
                        <button aria-label={`Remove ${item.text}`} onClick={() => { setPacking(value => value.filter(entry => entry.id !== item.id)); setPacked(value => value.filter(id => id !== item.id)); logActivity("Packing", "Deleted", item.text); announceRemoval("Packing item removed"); }}><Trash2 size={16} /></button>
                      </div>
                    ))}
                    {!visible.length && <p>{searchText ? "No matching items" : !items.length ? "No items yet" : packFilter === "To pack" ? "All packed!" : "Nothing packed yet"}</p>}
                  </section>
                );
              })}
            </section>
          </div>
        )}
        {tab === "Audit Log" && <AuditLog key={activeTripId} entries={auditLog} today={todayKey} timezone={timezone}
          query={auditQuery} clearSearch={() => setAuditSearch({trip: activeTripId, text: ""})} />}
        {tab === "Notes" && <Notes query={query} clearSearch={closeSearch} key={activeTripId} tripId={activeTripId} value={tripNotes} onChange={setTripNotes} syncStatus={syncStatus} />}
        {tab === "Mia Budget" && <Budget value={budget} onChange={setBudget} />}
      </section>
      {modal && (
        <div
          className="backdrop"
          role="presentation"
          onKeyDown={event => {
            // Dropdown menus in portals manage their own keyboard focus.
            if (event.defaultPrevented || !event.currentTarget.contains(event.target as Node)) return;
            if (event.key === "Escape" && !event.nativeEvent.isComposing) closeModal();
            if (event.key !== "Tab") return;
            const controls = Array.from(event.currentTarget.querySelectorAll<HTMLElement>(
              "input,button,textarea,select,a[href],[tabindex]"
            )).filter(el => el.tabIndex >= 0 && !el.matches(":disabled") && el.getClientRects().length);
            const first = controls[0], last = controls.at(-1);
            if (first && last && event.target === (event.shiftKey ? first : last)) {
              event.preventDefault();
              (event.shiftKey ? last : first).focus();
            }
          }}
          onMouseDown={(event) => { if (event.target === event.currentTarget) closeModal(); }}
        >
          <div className={modal === "expense" ? "modal expense-dialog" : "modal"} role="dialog" aria-modal="true" aria-labelledby="modal-title">
            <button ref={modalClose} className="close" aria-label="Close dialog" onClick={() => closeModal()}>
              <X size={19} />
            </button>
            <h2 id="modal-title">{modalTitle}</h2>
            {modal === "plan" ? (
              <form key={editing ? `${editing.type}-${editing.item.id}` : "new-plan"} onSubmit={addPlan}>
                <label htmlFor="field-kind">
                  What are you adding?
                  <Dropdown name="kind" id="field-kind" value={entryKind} onValueChange={value => setEntryKind(value as Plan["type"] | Reservation["kind"])} options={["Activity", "Travel", "Food", "Flight", "Hotel", "Dining", "Tickets", "Transport", "Other"]} />
                </label>
                <Field
                  name="title"
                  label={entryKind === "Flight" ? "Flight name" : entryKind === "Hotel" ? "Hotel name" : `${entryKind} name`}
                  placeholder={entryKind === "Flight" ? "e.g. Honolulu to Tokyo" : entryKind === "Hotel" ? "e.g. Shinjuku hotel" : "e.g. Sunset picnic"}
                  defaultValue={editing?.type === "plan" || editing?.type === "reservation" ? editing.item.title : ""}
                />
                <div className="formrow">
                  <Field
                    name="date"
                    label="Date"
                    type="date"
                    defaultValue={editing?.type === "plan" || editing?.type === "reservation" ? editing.item.date : planDefaultDate || todayKey}
                  />
                  <Field name="time" label="Time (optional)" required={false} placeholder="e.g. 8:30 AM" defaultValue={(editing?.type === "plan" || editing?.type === "reservation") && editing.item.time ? friendlyTime(editing.item.time) : ""} />
                </div>
                <LocationFields flight={entryKind === "Flight"} initial={editing?.type === "plan" ? editing.item.place : editing?.type === "reservation" ? editing.item.location : ""} />
                {entryKind !== "Activity" && entryKind !== "Travel" && entryKind !== "Food" && <>
                  {entryKind === "Flight" && <div className="formrow"><Field name="flightNumber" label="Flight number (optional)" placeholder="e.g. NH181" required={false} defaultValue={editing?.type === "reservation" ? editing.item.flightNumber : ""} /><Field name="arrivalTime" label="Arrival time (optional)" required={false} placeholder="e.g. 4:15 PM" defaultValue={editing?.type === "reservation" && editing.item.arrivalTime ? friendlyTime(editing.item.arrivalTime) : ""} /></div>}
                  <Field name="confirmation" label="Confirmation number (optional)" placeholder="Booking reference" required={false} defaultValue={editing?.type === "reservation" ? editing.item.confirmation : ""} />
                </>}
                {(entryKind === "Activity" || entryKind === "Travel" || entryKind === "Food") && <>
                  <Field name="endTime" label="End / closing time (optional)" required={false} placeholder="e.g. 10:00 PM" defaultValue={editing?.type === "plan" && editing.item.endTime ? friendlyTime(editing.item.endTime) : ""} />
                  <label className="hours-pending-field"><input name="hoursPending" type="checkbox" defaultChecked={editing?.type === "plan" && editing.item.hoursPending} /> Hours not confirmed yet</label>
                </>}
                <label>Notes (optional)<textarea name="notes" rows={2} placeholder="Room details, opening hours, or reminders…" defaultValue={editing?.type === "plan" || editing?.type === "reservation" ? editing.item.notes || "" : ""} /></label>
                <div className="itinerary-form-actions">
                  <button className="primary confirm-save">{editing ? "Save changes" : "Add to itinerary"}</button>
                  {(editing?.type === "plan" || editing?.type === "reservation") && <button type="button" className="delete-itinerary" onClick={deleteEditingItinerary}><Trash2 size={16} /> Delete itinerary item</button>}
                </div>
              </form>
            ) : modal === "person" ? (
              <div className="traveler-manager">
                <Profiles onFirstName={(owner, name) => setPeople(current => current.map(person =>
                  (person.account ?? person.name) === owner ? { ...person, account: owner, name } : person
                ))} />
              </div>
            ) : modal === "reservation" ? (
              <form onSubmit={addReservation}>
                <div className="formrow">
                  <label htmlFor="field-kind">Type<Dropdown name="kind" id="field-kind" options={["Flight", "Hotel", "Dining", "Tickets", "Transport", "Other"]} /></label>
                  <Field name="title" label="Reservation name" placeholder="e.g. Hotel check-in" />
                </div>
                <div className="formrow">
                  <Field name="date" label="Date" type="date" defaultValue={todayKey} />
                  <Field name="time" label="Time" placeholder="e.g. 8:30 AM" />
                </div>
                <div className="formrow">
                  <Field name="flightNumber" label="Flight number (optional)" required={false} placeholder="e.g. NH181" />
                  <Field name="arrivalTime" label="Arrival time (optional)" required={false} placeholder="e.g. 4:15 PM" />
                </div>
                <Field name="location" label="Location" placeholder="Address, airport, or venue" />
                <Field name="confirmation" label="Confirmation number (optional)" required={false} placeholder="Booking reference" />
                <button className="primary confirm-save">Save booking</button>
              </form>
            ) : modal === "rename-trip" ? (
              <form onSubmit={(event) => {
                event.preventDefault();
                const input = event.currentTarget.elements.namedItem("name") as HTMLInputElement;
                const name = input.value.trim();
                if (!name) { input.setCustomValidity("Enter a trip name."); input.reportValidity(); return; }
                if (!renameTarget) { closeModal(); setToast("Trip no longer available"); return; }
                const current = renameId === activeTripId;
                const previous = current ? tripName : renameTarget.tripName;
                if (name !== previous) {
                  const detail = `${previous} → ${name}`;
                  if (current) {
                    logActivity("Trip", "Renamed", detail);
                    setTripName(name);
                  } else {
                    const entry: AuditEntry = { id: crypto.randomUUID(), at: Date.now(), category: "Trip", action: "Renamed", detail, actor: "Shared user" };
                    setTrips(items => items.map(trip => trip.id === renameId
                      ? { ...trip, tripName: name, auditLog: [entry, ...(trip.auditLog ?? [])].slice(0, 250) }
                      : trip));
                  }
                }
                closeModal();
                setToast("Trip renamed");
              }}>
                <label>Trip name<input name="name" required maxLength={120} defaultValue={renameId === activeTripId ? tripName : renameTarget?.tripName} onInput={(event) => event.currentTarget.setCustomValidity("")} /></label>
                <button className="primary confirm-save">Save name</button>
              </form>
            ) : modal === "trip" ? (
              <form onSubmit={addTrip}>
                <Field name="name" label="Trip name" placeholder="e.g. Japan Winter 2026" />
                <button className="primary confirm-save"><CirclePlus size={17} /> Create trip</button>
              </form>
            ) : modal === "link" ? (
              <form key={editing?.type === "link" ? editing.item.id : "new-link"} onSubmit={addLink}>
                <Field name="label" label="Link name" placeholder="e.g. Disneyland tickets" defaultValue={editing?.type === "link" ? editing.item.label : ""} />
                <Field name="url" label="Web address" type="url" placeholder="https://…" defaultValue={editing?.type === "link" ? editing.item.url : ""} />
                <button className="primary confirm-save"><ExternalLink size={17} /> {editing?.type === "link" ? "Save changes" : "Save link"}</button>
              </form>
            ) : modal === "packing" ? (
              <form key={editing?.type === "packing" ? editing.item.id : "new-packing"} onSubmit={addPackingItem}>
                {editing?.type === "packing" ? <Field name="item" label="Item" defaultValue={editing.item.text} /> :
                  <label>Items · one per line<textarea name="item" required rows={4} placeholder={"Phone charger\nTravel adapter\nHeadphones"} /></label>}
                <label htmlFor="field-ownerId">Who is packing it?
                  <Dropdown name="ownerId" id="field-ownerId" required defaultValue={editing?.type === "packing" ? editing.item.ownerId : people[0]?.id || ""} options={people.map(p => ({ value: p.id, label: p.name }))} />
                </label>
                <button className="primary confirm-save" disabled={!people.length}><Luggage size={17} /> {editing?.type === "packing" ? "Save changes" : "Add to their list"}</button>
              </form>
            ) : (
              <form className="expense-form" key={editing?.type === "expense" ? editing.item.id : "new-expense"} onSubmit={addExpense}>
                <div className="formrow">
                  <Field name="name" label="Expense name" placeholder="e.g. Dinner"
                    defaultValue={editing?.type === "expense" ? editing.item.name : ""} />
                  <Field name="amount" label="Amount (USD)" required={false} placeholder="Add later"
                    type="number" step="0.01"
                    defaultValue={editing?.type === "expense" ? String(editing.item.amount ?? "") : ""} />
                </div>
                <div className="formrow">
                  <label htmlFor="field-paidBy">
                    Paid by
                    <Dropdown name="paidBy" id="field-paidBy" defaultValue={editing?.type === "expense" ? editing.item.paidBy : people[0]?.id} options={people.map(p => ({ value: p.id, label: p.name }))} />
                  </label>
                  <label htmlFor="field-category">
                    Category
                    <Dropdown name="category" id="field-category" defaultValue={editing?.type === "expense" ? editing.item.category : "Food"} options={Array.from(new Set([
                      "Food", "Transport", "Activities", "Stay", "Shopping", "Other",
                      ...(editing?.type === "expense" && editing.item.category ? [editing.item.category] : [])
                    ]))} />
                  </label>
                </div>
                <fieldset>
                  <legend>Split with</legend>
                  <div className="split-people">
                    {people.map((p) => (
                      <label key={p.id}>
                        <input
                          type="checkbox"
                          name="splitWith"
                          value={p.id}
                          defaultChecked={editing?.type === "expense" ? editing.item.splitWith.includes(p.id) : true}
                        />
                        <span>{p.name}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>
                <Field name="notes" label="Notes (optional)" required={false} placeholder="Add a note…" defaultValue={editing?.type === "expense" ? editing.item.notes : ""} />
                <button className="primary confirm-save">{editing?.type === "expense" ? "Save changes" : "Add expense"}</button>
              </form>
            )}
          </div>
        </div>
      )}
      {toast && <div className="toast" role="status">{toast}
        {toast.endsWith(" removed") && !modal && historyStatus.undo && <button onClick={undoChange}>Undo</button>}
      </div>}
      <nav inert={!!modal} className="mobile-nav" aria-label="Primary mobile navigation">
        {nav.slice(0, 4).map((name, index) => {
          const Icon = navIcons[index];
          return <button type="button" key={name} className={tab === name ? "active" : ""} aria-current={tab === name ? "page" : undefined} onClick={() => navigate(name)}>
            <span><Icon aria-hidden="true" /></span>{name}
          </button>;
        })}
        <button type="button" className={!nav.slice(0, 4).includes(tab) ? "active" : ""} aria-controls="mobile-navigation" aria-expanded={mobileMenuOpen} aria-haspopup="dialog" onClick={openMobileMenu}>
          <span><Ellipsis aria-hidden="true" /></span>More
        </button>
      </nav>
      <dialog id="mobile-navigation" className="mobile-navigation" ref={mobileMenu} aria-label="Navigation menu"
        onClose={() => setMobileMenuOpen(false)}
        onPointerDown={(event) => {
          if (event.target !== event.currentTarget) return;
          const rect = event.currentTarget.getBoundingClientRect();
          if (event.clientY < rect.top || event.clientX < rect.left || event.clientX > rect.right) event.currentTarget.close();
        }}>
        <div className="more-heading">
          <Plane size={22} aria-hidden="true" /> Miaki
          <button type="button" className="mobile-navigation-close" aria-label="Close navigation menu" onClick={() => mobileMenu.current?.close()}><X size={20} aria-hidden="true" /></button>
        </div>
        <nav aria-label="More planner pages">
          {nav.slice(4).map((name, index) => {
            const Icon = navIcons[index + 4];
            return <button type="button" key={name} aria-current={tab === name ? "page" : undefined} onClick={() => navigate(name)}>
              <Icon size={20} aria-hidden="true" />{name}
            </button>;
          })}
        </nav>
        <div className="more-history" role="group" aria-label="Change history">
          <button type="button" disabled={!historyStatus.undo} onClick={() => { undoChange(); mobileMenu.current?.close(); }}><Undo2 size={18}/> Undo</button>
          <button type="button" disabled={!historyStatus.redo} onClick={() => { redoChange(); mobileMenu.current?.close(); }}><Redo2 size={18}/> Redo</button>
        </div>
        {sidebarSettings("mobile-zones", () => { mobileMenu.current?.close(); setModal("person"); })}
      </dialog>
    </main>
  );
}
function Title({
  over,
  title,
  sub,
  action,
  big,
}: {
  over: string;
  title: string;
  sub?: string;
  action?: React.ReactNode;
  big?: boolean;
}) {
  return (
    <div className={`title ${big ? "big" : ""}`}>
      <div>
        <small>{over}</small>
        <h2>{title}</h2>
        {sub && <p>{sub}</p>}
      </div>
      {action}
    </div>
  );
}
function Field({
  name,
  label,
  type = "text",
  placeholder,
  step,
  defaultValue,
  required = true,
}: {
  name: string;
  label: string;
  type?: string;
  placeholder?: string;
  step?: string;
  defaultValue?: string;
  required?: boolean;
}) {
  return (
    <label>
      {label}
      <input
        name={name}
        type={type}
        inputMode={type === "number" ? "decimal" : undefined}
        placeholder={placeholder}
        step={step}
        defaultValue={defaultValue}
        required={required}
      />
    </label>
  );
}
function Avatar({ p }: { p: Person }) {
  const blue = palette[Math.abs(Number(p.id) || 0) % palette.length];
  return (
    <i className="avatar" style={{ background: blue }}>
      {p.name.slice(0, 2).toUpperCase()}
    </i>
  );
}
function Empty({ text }: { text: string }) {
  return (
    <div className="empty">
      <Sparkles size={17} /><span>{text}</span>
    </div>
  );
}
function SettlementRow({ s }: { s: Payment }) {
  return (
    <div className="settlement">
      <Avatar p={s.from} />
      <div>
        <b>
          {s.from.name} <span>pays</span> {s.to.name}
        </b>
        <small>{s.from.name} owes {s.to.name}</small>
      </div>
      <strong>{cash(s.amount)}</strong>
      <span className="arrow">→</span>
      <Avatar p={s.to} />
    </div>
  );
}
