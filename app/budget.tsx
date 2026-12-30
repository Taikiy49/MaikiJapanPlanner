"use client";
import "./budget.css";
import Dropdown from "./dropdown";
import { useMemo, useState } from "react";
import { CalendarPlus, ChevronDown, CirclePlus, DollarSign, LineChart, PiggyBank, ReceiptText, Trash2, WalletCards } from "lucide-react";
import { BudgetData, BudgetItem, budgetTotals, recordBudgetMonth } from "@/lib/budget";

const money = (value: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(value || 0);
const currentMonth = () => new Date().toISOString().slice(0, 7);

export default function Budget({ value, onChange }: { value: BudgetData; onChange: (next: BudgetData) => void }) {
  const [month, setMonth] = useState(currentMonth), [message, setMessage] = useState("");
  const totals = useMemo(() => budgetTotals(value), [value]);
  const scale = Math.max(totals.committed, value.paycheck, 1);
  const updateItem = (id: string, patch: Partial<BudgetItem>) => onChange({ ...value, items: value.items.map((item) => item.id === id ? { ...item, ...patch } : item) });
  const addItem = () => onChange({ ...value, items: [...value.items, { id: crypto.randomUUID(), name: "New expense", amount: 0, recurring: false, kind: "bill" }] });
  const record = () => { onChange(recordBudgetMonth(value, month)); setMessage(`${month} saved to your monthly history.`); };
  return <div className="page budget-page" role="region" aria-label="Mia Budget">
    <h1>Mia’s budget</h1>
    <section className="budget-ledger">
      <div className="paycheck-field"><label htmlFor="budget-paycheck">Monthly paycheck</label><div><DollarSign size={20}/><input id="budget-paycheck" aria-label="Monthly paycheck" type="number" inputMode="decimal" min="0" step="0.01" placeholder="0.00" value={value.paycheck || ""} onChange={(e) => onChange({ ...value, paycheck: Number(e.target.value) })}/></div><Recurring name="Monthly paycheck" checked={value.paycheckRecurring} onChange={(checked) => onChange({ ...value, paycheckRecurring: checked })}/></div>
      <div className={`remaining-number ${totals.remaining < 0 ? "negative" : ""}`}><span>Remaining</span><b>{money(totals.remaining)}</b>{totals.remaining < 0 && <small>Over budget</small>}</div>
    <section className="budget-summary" aria-label="Budget summary">
      <Metric icon={<ReceiptText/>} label="Bills" value={money(totals.bills)}/><Metric icon={<PiggyBank/>} label="Savings" value={money(totals.saved)}/><Metric icon={<WalletCards/>} label="Total committed" value={money(totals.committed)}/>
    </section>
      <div className="allocation" aria-hidden="true">
        <span style={{width: totals.bills / scale * 100 + "%"}} />
        <span style={{width: totals.saved / scale * 100 + "%"}} />
      </div>
    </section>

    <section className="budget-grid">
      <div className="card commitments-card"><header><h2>Commitments</h2><button className="soft" aria-label="Add commitment" title="Add commitment" onClick={addItem}><CirclePlus size={16}/> Add item</button></header>
        <div aria-hidden="true" className="budget-labels"><span>Name</span><span>Type</span><span>Amount</span><span>Recurring</span></div>
        {!value.items.length && <p className="budget-empty">Add a bill or savings goal to get started.</p>}
        <div className="commitment-list">{value.items.map((item) => <div className="commitment-row" key={item.id}>
          <input aria-label="Commitment name" placeholder="Item name" value={item.name} onChange={(e) => updateItem(item.id, { name: e.target.value })}/>
          <Dropdown label={`${item.name} type`} options={[{ value: "bill", label: "Bill" }, { value: "saving", label: "Savings" }]} value={item.kind} onValueChange={kind => updateItem(item.id, { kind: kind as BudgetItem["kind"] })} />
          <label className="money-input"><DollarSign size={14}/><input aria-label={`${item.name} amount`} type="number" inputMode="decimal" min="0" step="0.01" placeholder="0.00" value={item.amount || ""} onChange={(e) => updateItem(item.id, { amount: Number(e.target.value) })}/></label>
          <Recurring name={item.name || "Commitment"} checked={item.recurring} onChange={(recurring) => updateItem(item.id, { recurring })}/>
          <button className="icon-button" aria-label={`Remove ${item.name}`} onClick={() => onChange({ ...value, items: value.items.filter((entry) => entry.id !== item.id) })}><Trash2 size={15}/></button>
        </div>)}</div>
        <footer><p>Recurring amounts carry over. One-time amounts reset when you record the month.</p><label>Month<input aria-label="Budget month" type="month" value={month} onChange={(e) => setMonth(e.target.value)}/></label><button className="primary confirm-save" disabled={!month} onClick={record}><CalendarPlus size={16}/> Record month</button></footer>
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
function Metric({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) { return <div><i>{icon}</i><span><small>{label}</small><b>{value}</b></span></div>; }
function BudgetHistory({ months }: { months: BudgetData["months"] }) {
  return <div className="budget-months">{[...months].sort((a, b) => b.month.localeCompare(a.month)).map((entry) => {
    const label = new Date(`${entry.month}-02T12:00:00`).toLocaleDateString("en-US", { month: "long", year: "numeric" });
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
