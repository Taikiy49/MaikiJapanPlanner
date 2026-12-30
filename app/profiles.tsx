"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Copy, ContactRound, Plane, IdCard, Pencil, Plus, Trash2 } from "lucide-react";
import type { Field, Owner } from "@/lib/profile";
import { isBasic, travelerRows, validBirthday, fixedCount, months, loyalty, profileSummary } from "@/lib/profile-basics";
import Dropdown from "./dropdown";
import styles from "./profiles.module.css";

type DraftField = Field & { custom?: boolean };

type Profile = { owner: Owner; partner: Owner; fields: Field[]; shared: Field[]; version: string | null };

function ProfileValue({ label, value }: { label: string; value: string }) {
  const [status, setStatus] = useState("");
  useEffect(() => {
    if (!status) return;
    const timer = window.setTimeout(() => setStatus(""), 1800);
    return () => window.clearTimeout(timer);
  }, [status]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setStatus("Copied");
    } catch {
      setStatus("Select the text to copy manually.");
    }
  }

  return <dd>
    <span className={value ? undefined : styles.missing}>{value || "Not added"}</span>
    {value && <button type="button" className={styles.copy} onClick={copy}
      aria-label={`Copy ${label}`} title={`Copy ${label}`}>
      {status === "Copied" ? <Check size={16} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
    </button>}
    <span role="status" className={status === "Copied" ? "sr-only" : styles.copyError}>{status}</span>
  </dd>;
}

export default function Profiles({ onFirstName }: { onFirstName: (owner: Owner, name: string) => void }) {
  const [data, setData] = useState<Profile>();
  const [draft, setDraft] = useState<DraftField[]>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("Loading profiles…");

  const form = useRef<HTMLFormElement>(null);
  const [reload, setReload] = useState(0);
  const [invalid, setInvalid] = useState<number>();
  const [mine, setMine] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/profile", { cache: "no-store", signal: controller.signal }).then(async response => {
      if (response.status === 401 || response.status === 403) return setMessage("Traveler profiles are available only to Mia and Taiki.");
      if (!response.ok) throw new Error();
      setData(await response.json());
      setMessage("");
    }).catch(() => {
      if (!controller.signal.aborted) setMessage("Couldn’t load profiles.");
    });
    return () => controller.abort();
  }, [reload]);

  if (!data) return <div className={styles.profiles}>
    <p role="status">{message}</p>
    {message === "Couldn’t load profiles." && <button type="button" className={styles.edit}
      onClick={() => { setMessage("Loading profiles…"); setReload(n => n + 1); }}>Try again</button>}
  </div>;
  const own = travelerRows(data.fields);
  const other = travelerRows(data.shared);
  const fields = mine ? own : other;
  const selected = mine ? data.owner : data.partner;

  const names = new Map<string, string>();
  for (const { label } of [...data.fields, ...data.shared]) {
    const key = label.trim().toLowerCase();
    if (!isBasic(key) && !loyalty.some(l => l.toLowerCase() === key) && !names.has(key)) names.set(key, label.trim());
  }
  const choices = Array.from(names, ([key, label]) => ({ value: "name:" + key, label }));
  choices.push({ value: "custom", label: "Custom field…" });
  const blank = { label: "", value: "", shared: true };

  function focusField(index: number, valueOnly = false) {
    requestAnimationFrame(() => {
      const row = form.current?.querySelector(`[data-field="${index}"]`);
      row?.querySelector<HTMLElement>(valueOnly ? "input[data-value]" : 'input:not([type=hidden]), button[role=combobox]')?.focus();
    });
  }

  function startEdit(index: number) {
    setDraft(fields);
    setInvalid(undefined);
    setMessage("");
    focusField(index);
  }

  async function save() {
    if (!draft || !data || busy) return;
    if (!validBirthday(draft)) {
      setInvalid(3);
      const missing = draft.slice(3, 6).findIndex(f => !f.value.trim());
      return focusField(missing < 0 ? 4 : 3 + missing);
    }
    const incomplete = draft.findIndex((f, i) => i >= fixedCount && (!f.label.trim() || !f.value.trim()));
    if (incomplete >= 0) {
      setInvalid(incomplete);
      return focusField(incomplete, !!draft[incomplete].label.trim());
    }
    setInvalid(undefined);
    setMessage("");
    const saved = draft.filter((field, i) => i >= fixedCount || field.value.trim()).map(({ label, value }) => ({ label: label.trim(), value: value.trim(), shared: true }));
    setBusy(true);
    try {
      const response = await fetch("/api/profile", {
        method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fields: saved, version: data.version }),
      });
      if (response.status === 409) return setMessage("Your profile changed elsewhere. Reopen Travelers before editing.");
      if (!response.ok) throw new Error();
      setData({ ...data, fields: saved, version: (await response.json()).version });
      setDraft(undefined);
      onFirstName(data.owner, draft[0].value.trim() || data.owner);
      setMessage("Profile saved.");
    } catch {
      setMessage("Couldn’t save. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  const summary = profileSummary(fields, selected);
  const groups = [
    { title: "Personal details", Icon: ContactRound, rows: summary.slice(0, 2) },
    { title: "Airline rewards", Icon: Plane, rows: summary.slice(2, 2 + loyalty.length) },
    { title: "Travel details", Icon: IdCard, rows: summary.slice(2 + loyalty.length) },
  ];

  return <div className={styles.profiles}>
    <div className={styles.tabs} role="group" aria-label="Traveler profiles">
      {(["Mia","Taiki"] as const).map(account => {
        const name = (account === data.owner ? own : other)[0].value || account;
        return <button key={account} type="button" aria-pressed={selected === account}
          disabled={!!draft && selected !== account} onClick={() => { setMine(account === data.owner); setMessage(""); }}>
          <span aria-hidden="true" className="avatar">{name.slice(0,2).toUpperCase()}</span>{name}
        </button>;
      })}
    </div>
    {draft ? <form ref={form} noValidate onChange={() => { setInvalid(undefined); setMessage(""); }} onSubmit={event => { event.preventDefault(); void save(); }} autoComplete="off">
      <fieldset disabled={busy}>
        {[0, 3].map(start => <div key={start} className={styles.basicGroup}>
          <h4>{start ? "Date of birth" : "Full name"}</h4>
          <div className={styles.parts}>
            {draft.slice(start,start+3).map((field, offset) => {
              const index = start + offset;
              const update = (patch: Partial<Field>) => setDraft(draft.map((f,j) => j === index ? {...f,...patch} : f));
              return <div key={field.label} data-field={index}>
                {index === 3 ? <div className={styles.part}>Month
                  <Dropdown label="Birth month" disabled={busy} value={field.value ? String(Number(field.value)) : "none"}
                    options={[{label:"Month",value:"none"}, ...months.map((label,i) => ({label,value:String(i+1)}))]}
                    onValueChange={value => update({value: value === "none" ? "" : value})}/>
                </div> : <label className={styles.part}>{start ? (index === 4 ? "Day" : "Year") : field.label}
                  <input name={field.label} aria-invalid={!!start && invalid === 3} aria-describedby={start && invalid === 3 ? "birthday-error" : undefined} autoComplete={["given-name","additional-name","family-name","","bday-day","bday-year"][index]}
                    placeholder={start ? (index === 4 ? "DD" : "YYYY") : offset === 1 ? "Optional" : field.label}
                    inputMode={start ? "numeric" : "text"} maxLength={start ? (index === 4 ? 2 : 4) : 400}
                    value={field.value} onChange={e => update({value:e.target.value})}/>
                </label>}
              </div>;
            })}
          </div>
          {start === 3 && invalid === 3 && <p className={styles.warning} role="alert" id="birthday-error">
            Enter a valid date of birth with a four-digit year, or leave all three fields blank.
          </p>}
        </div>)}
        <div className={styles.basicGroup}>
          <h4>Airline loyalty numbers</h4>
          {loyalty.map((label,i) => <label className={styles.airline} key={label} data-field={6+i}>{label}
            <input name={label} spellCheck={false} value={draft[6+i].value} maxLength={400} placeholder="Member number" autoComplete="off"
              onChange={e => setDraft(draft.map((field,j) => j === 6+i ? {...field,value:e.target.value} : field))}/>
          </label>)}
        </div>
        {draft.slice(fixedCount).map((field, offset) => {
          const i = offset + fixedCount;
          const change = (patch: Partial<DraftField>) => setDraft(draft.map((f,j) => i === j ? {...f,...patch} : f));
          return <div key={i} className={styles.entry} data-field={i}>
            <div className={styles.name}>
              {names.size > 0 && (field.custom || !isBasic(field.label)) && <Dropdown label={"Field name " + (i+1)} options={choices}
                placeholder="Choose a field" disabled={busy} required
                value={field.custom ? "custom" : field.label ? "name:" + field.label.trim().toLowerCase() : ""}
                onValueChange={key => change(key === "custom"
                  ? { custom: true }
                  : { custom: false, label: names.get(key.slice(5)) ?? "" })} />}
              {(field.custom || !names.size || isBasic(field.label)) && <input name={`field-${i}`} required maxLength={64}
                aria-label={"Custom field name " + (i+1)} placeholder="Field name" value={field.label}
                onChange={e => change({label:e.target.value})}/>}
            </div>
            <input data-value name={`value-${i}`} aria-invalid={invalid === i} aria-describedby={invalid === i ? "field-error" : undefined} required maxLength={400} aria-label={field.label || "Value"} placeholder="Value" autoComplete="off" value={field.value} onChange={e => change({value:e.target.value})}/>
            <button className={styles.remove} type="button" aria-label={"Remove " + (field.label || "field")} onClick={() => { setInvalid(undefined); setDraft(draft.filter((_,j) => i !== j)); }}><Trash2 size={16}/></button>
            {invalid === i && <p id="field-error" role="alert" className={styles.warning}>Enter a field name and value, or remove this field.</p>}
          </div>;
        })}
        <div className={styles.actions}>
          <button className={styles.add} type="button" disabled={draft.length >= 69} onClick={() => { setDraft([...draft,blank]); focusField(draft.length); }}><Plus size={15}/> Add field</button>
          <button className={styles.cancel} type="button" onClick={() => { setDraft(undefined); setMessage(""); }}>Cancel</button>
          <button className="primary" type="submit">{busy ? "Saving…" : "Save profile"}</button>
        </div>
      </fieldset>
    </form> : <div key={selected} className={styles.groups}>
      {groups.map(({ title, Icon, rows }, index) => rows.length > 0 && (
        <section key={title} aria-label={title}>
          <div className={styles.heading}>
            <h3><Icon size={16} aria-hidden="true"/>{title}</h3>
            {index === 0 && mine && <button type="button" className={styles.edit}
              onClick={() => startEdit(0)}>
              <Pencil size={14} aria-hidden="true"/> Edit profile
            </button>}
          </div>
          <dl className={styles.details}>
            {rows.map((field,i) => <div className={styles.row} key={i}>
              <dt>{field.label}</dt>
              {mine && !field.value && index < 2 ? <dd className={styles.missingAction}>
                <button type="button" className={styles.edit} aria-label={`Add ${field.label}`}
                  onClick={() => startEdit(index === 1 ? 6 + i : i * 3)}><Plus size={14} aria-hidden="true"/>Add</button>
              </dd> : <ProfileValue label={field.label} value={field.value} />}
            </div>)}
          </dl>
        </section>
      ))}
    </div>}
    {message && <p role="status">{message}</p>}
  </div>;
}
