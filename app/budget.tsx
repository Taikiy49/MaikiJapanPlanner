"use client";
import "./budget.css";
import Dropdown from "./dropdown";
import { useMemo, useRef, useState } from "react";
import { CalendarPlus, ChevronDown, Plus, DollarSign, LineChart, Trash2 } from "lucide-react";
import { BudgetData, BudgetItem, budgetTotals, recordBudgetMonth } from "@/lib/budget";

const dollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const money = (value: number) => dollars.format(Math.round(value * 100) / 100 || 0);
const currentMonth = () => {
  const today = new Date();
  return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}`;
};
const monthLabel = (month: string) => new Date(`${month}-02T12:00:00`).toLocaleDateString("en-US", { month: "long", year: "numeric" });

export default function Budget({ value, onChange }: { value: BudgetData; onChange: (next: BudgetData) => void }) {
  const [month, setMonth] = useState(currentMonth), [message, setMessage] = useState("");
  const [confirmMonth, setConfirmMonth] = useState("");
  const pendingFocus = useRef("");
  const cancelReplace = useRef<HTMLButtonElement>(null);
  const recordButton = useRef<HTMLButtonElement>(null);
  const resetConfirm = () => {
    setConfirmMonth("");
    requestAnimationFrame(() => recordButton.current?.focus());
  };
  const onReplaceKey = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === "Escape") resetConfirm();
  };
  const totals = useMemo(() => budgetTotals(value), [value]);
  const recurring = value.items.reduce((total, item) => total + (item.recurring ? item.amount : 0), 0);
  const overBudget = Math.round(totals.remaining * 100) < 0;
  const scale = Math.max(totals.committed, value.paycheck, 1);
  const validMonth = /^(?!0000)\d{4}-(0[1-9]|1[0-2])$/.test(month);
  const exists = value.months.some(entry => entry.month === month);
  const confirming = exists && confirmMonth === month;
  const update = (changes: Partial<BudgetData>) => {
    setMessage("");
    setConfirmMonth("");
    onChange({ ...value, ...changes });
  };
  const updateItem = (id: string, patch: Partial<BudgetItem>) => update({
    items: value.items.map(item => item.id === id ? { ...item, ...patch } : item),
  });
  const addItem = () => {
    const id = crypto.randomUUID();
    pendingFocus.current = id;
    update({ items: [...value.items, { id, name: "New expense", amount: 0, recurring: false, kind: "bill" }] });
  };
  const record = () => {
    if (!validMonth) return;
    if (exists && !confirming) {
      setMessage("");
      setConfirmMonth(month);
      requestAnimationFrame(() => cancelReplace.current?.focus());
      return;
    }
    onChange(recordBudgetMonth(value, month));
    resetConfirm();
    setMessage(`${monthLabel(month)} recorded in monthly history.`);
  };
  return <div className="page budget-page" role="region" aria-label="Mia Budget">
    <h1>Mia’s budget</h1>
    <section className="budget-ledger">
      <div className="paycheck-field">
        <label htmlFor="budget-paycheck">Monthly paycheck</label>
        <div>
          <DollarSign size={20} aria-hidden="true" />
          <Amount id="budget-paycheck" label="Monthly paycheck" value={value.paycheck} onChange={paycheck => update({ paycheck })} />
        </div>
        <Recurring name="Monthly paycheck" checked={value.paycheckRecurring} onChange={paycheckRecurring => update({ paycheckRecurring })} />
      </div>
      <div className={`remaining-number ${overBudget ? "negative" : ""}`}>
        <span>{overBudget ? "Over budget" : "Remaining"}</span>
        <b>{money(totals.remaining)}</b>
      </div>
      <section className="budget-summary" aria-label="Budget summary">
        <Metric label="Bills" value={money(totals.bills)} />
        <Metric label="Savings" value={money(totals.saved)} />
        <Metric label="Total committed" value={money(totals.committed)} />
      </section>
      <div className="allocation" aria-hidden="true">
        <span style={{width: totals.bills / scale * 100 + "%"}} />
        <span style={{width: totals.saved / scale * 100 + "%"}} />
      </div>
    </section>

    <section className="budget-grid">
      <div className="card commitments-card">
        <header>
          <h2>Commitments</h2>
          <button className="soft" onClick={addItem}><Plus size={17} aria-hidden="true" /> Add item</button>
        </header>
        {!!value.items.length && <div aria-hidden="true" className="budget-labels"><span>Name</span><span>Type</span><span>Amount</span><span>Recurring</span></div>}
        {!value.items.length && <p className="budget-empty">Add a bill or savings goal to get started.</p>}
        <div className="commitment-list">{value.items.map((item, index) => (
          <div className="commitment-row" key={item.id}>
            <input aria-label={`Commitment ${index + 1} name`} name={`name-${item.id}`} autoComplete="off" placeholder="Item name…"
              ref={field => {
                if (field && pendingFocus.current === item.id) {
                  pendingFocus.current = "";
                  field.focus();
                  field.select();
                }
              }}
              value={item.name} onChange={e => updateItem(item.id, { name: e.target.value })}
              onKeyDown={event => {
                if (event.key === "Enter" && !event.nativeEvent.isComposing) {
                  event.currentTarget.parentElement?.querySelector<HTMLInputElement>(".money-input input")?.focus();
                }
              }} />
            <Dropdown label={`${item.name || "Commitment"} type`} options={[{ value: "bill", label: "Bill" }, { value: "saving", label: "Savings" }]}
              value={item.kind} onValueChange={kind => updateItem(item.id, { kind: kind as BudgetItem["kind"] })} />
            <label className="money-input" htmlFor={`amount-${item.id}`}>
              <DollarSign size={14} aria-hidden="true" />
              <Amount id={`amount-${item.id}`} label={`${item.name || "Commitment"} amount`} value={item.amount} onChange={amount => updateItem(item.id, { amount })} />
            </label>
            <Recurring name={item.name || "Commitment"} checked={item.recurring} onChange={recurring => updateItem(item.id, { recurring })} />
            <button className="icon-button" aria-label={`Remove ${item.name || "commitment"}`} onClick={() => update({ items: value.items.filter(entry => entry.id !== item.id) })}>
              <Trash2 size={16} aria-hidden="true" />
            </button>
          </div>
        ))}</div>
        <footer>
          <p><strong>{money(recurring)} in recurring commitments</strong>One-time amounts reset when you record the month.</p>
          <label>Month<input aria-label="Budget month" name="budget-month" type="month" value={month} placeholder="YYYY-MM"
            onChange={event => { setMonth(event.target.value); setConfirmMonth(""); setMessage(""); }}/></label>
          {confirming ? <div className="budget-replace">
            <span role="alert">Replace the saved budget for {monthLabel(month)}?</span>
            <button className="soft" ref={cancelReplace} onKeyDown={onReplaceKey} onClick={resetConfirm}>Cancel</button>
            <button className="primary" onKeyDown={onReplaceKey} onClick={record}>Replace month</button>
          </div> : <button className="primary" ref={recordButton} disabled={!validMonth} onClick={record}><CalendarPlus size={16} aria-hidden="true" />Record month</button>}
        </footer>
        {message && <div className="budget-message" role="status">{message}</div>}
      </div>
    </section>
    <section className="card budget-history"><header><h2>Monthly history</h2></header>{value.months.length ? <BudgetHistory months={value.months}/> : <div className="budget-empty"><LineChart size={18}/><p>Recorded months will appear here.</p></div>}</section>
  </div>;
}

function Recurring({ name, checked, onChange }: { name: string; checked: boolean; onChange: (value: boolean) => void }) {
  return <button type="button" className="carry-toggle" role="switch" aria-checked={checked}
    aria-label={`Recurring amount for ${name}`} title="Carry this amount into the next month"
    onClick={() => onChange(!checked)}>
    <span aria-hidden="true" /> <span>Recurring</span>
  </button>;
}
// Keep intermediate decimal input (e.g. "0.") intact while editing.
function Amount({ id, label, value, onChange }: { id: string; label: string; value: number; onChange: (amount: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  return <input id={id} name={id} aria-label={label} autoComplete="off" type="text" inputMode="decimal"
    placeholder="0.00" value={draft !== null && (Number(draft) || 0) === value ? draft : (value ? value.toFixed(2) : "")}
    onFocus={event => event.currentTarget.select()}
    onBlur={() => setDraft(null)}
    onChange={event => {
      const raw = event.target.value.trim();
      const text = /^\$?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d*)?$/.test(raw) ? raw.replace(/[$,]/g, "") : raw;
      if (!/^\d*(?:\.\d{0,2})?$/.test(text) || !Number.isSafeInteger(Math.round((Number(text) || 0) * 100))) return;
      setDraft(text);
      onChange(Number(text) || 0);
    }} />;
}

function Metric({ label, value }: { label: string; value: string }) {
  return <div><span><small>{label}</small><b>{value}</b></span></div>;
}
function BudgetHistory({ months }: { months: BudgetData["months"] }) {
  return <div className="budget-months">{[...months].sort((a, b) => b.month.localeCompare(a.month)).map((entry) => {
    const label = monthLabel(entry.month);
    return <details className="budget-month" key={entry.month}>
      <summary>
        <span className="budget-month-heading"><ChevronDown size={16} aria-hidden="true"/><strong>{label}</strong></span>
        <span><small>Paycheck</small><b>{money(entry.paycheck)}</b></span>
        <span><small>Bills</small><b>{money(entry.bills)}</b></span>
        <span><small>Savings</small><b>{money(entry.saved)}</b></span>
        <span className={entry.remaining < 0 ? "negative" : ""}><small>Remaining</small><b>{money(entry.remaining)}</b></span>
      </summary>
      <div className="budget-month-details">
        <dl className="budget-entry-list">
          <div><dt>Paycheck{entry.paycheckRecurring !== undefined && <small>{entry.paycheckRecurring ? "Recurring" : "One-time"}</small>}</dt><dd>{money(entry.paycheck)}</dd></div>
          {entry.items?.map((item, index) => <div key={`${item.id}-${index}`}><dt>{item.name || "Unnamed commitment"}<small>{item.kind === "saving" ? "Savings" : "Bill"} · {item.recurring ? "Recurring" : "One-time"}</small></dt><dd>{money(item.amount)}</dd></div>)}
          <div className="budget-entry-total"><dt>Total committed</dt><dd>{money(entry.bills + entry.saved)}</dd></div>
        </dl>
        {entry.items === undefined && <p className="budget-history-note">Only totals were saved for this month. Individual commitment details are available for months recorded from now on.</p>}
        {entry.items?.length === 0 && <p className="budget-history-note">No commitments recorded for this month.</p>}
      </div>
    </details>;
  })}</div>;
}
