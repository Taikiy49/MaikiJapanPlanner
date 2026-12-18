"use client";

import { useEffect, useState } from "react";
import { Eye, EyeOff, Plus, X } from "lucide-react";
import type { Field, Owner } from "@/lib/profile";
import Dropdown from "./dropdown";
import styles from "./profiles.module.css";

type DraftField = Field & { custom?: boolean };

type Profile = { owner: Owner; partner: Owner; fields: Field[]; shared: Field[]; version: string | null };

export default function Profiles() {
  const [data, setData] = useState<Profile>();
  const [draft, setDraft] = useState<DraftField[]>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("Loading profiles…");
  const [shown, setShown] = useState(false);
  const [mine, setMine] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/profile", { cache: "no-store", signal: controller.signal }).then(async response => {
      if (!response.ok) throw new Error();
      setData(await response.json());
      setMessage("");
    }).catch(() => {
      if (!controller.signal.aborted) setMessage("Couldn’t load profiles. Reopen Travelers to retry.");
    });
    return () => controller.abort();
  }, []);

  if (!data) return <p role="status">{message}</p>;
  const fields = mine ? data.fields : data.shared;
  const names = new Map<string, string>();
  for (const { label } of [...data.fields, ...data.shared]) {
    const key = label.trim().toLowerCase();
    if (!names.has(key)) names.set(key, label.trim());
  }
  const choices = Array.from(names, ([key, label]) => ({ value: "name:" + key, label }));
  choices.push({ value: "custom", label: "Custom field…" });
  const blank = { label: "", value: "", shared: data.owner === "Taiki" };

  async function save() {
    if (!draft || !data) return;
    const saved = draft.map(({ label, value, shared }) => ({ label: label.trim(), value, shared }));
    if (saved.some(field => !field.label)) return setMessage("Enter a field name.");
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
      setShown(false);
      setMessage("Profile saved.");
    } catch {
      setMessage("Couldn’t save. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return <div className={styles.profiles}>
    <div className={styles.bar}>
      {[data.owner, data.partner].map(name => <button type="button" key={name}
        className="soft" aria-pressed={mine === (name === data.owner)} disabled={!!draft}
        onClick={() => { setMine(name === data.owner); setShown(false); setMessage(""); }}>
        {name === data.owner ? "My profile" : name + "’s profile"}
      </button>)}
      {(!!fields.length || !!draft) && <button type="button" className="soft" aria-label={shown ? "Hide values" : "Show values"}
        onClick={() => setShown(!shown)}>{shown ? <EyeOff size={17}/> : <Eye size={17}/>}</button>}
    </div>
    {draft ? <form onSubmit={event => { event.preventDefault(); void save(); }} autoComplete="off">
      <fieldset disabled={busy}>
        {draft.map((field, i) => {
          const change = (patch: Partial<DraftField>) => setDraft(draft.map((f,j) => i === j ? {...f,...patch} : f));
          return <div key={i} className={styles.entry}>
            <div className={styles.name}>
              {names.size > 0 && <Dropdown label={"Field name " + (i+1)} options={choices}
                placeholder="Choose a field" disabled={busy} required
                value={field.custom ? "custom" : field.label ? "name:" + field.label.trim().toLowerCase() : ""}
                onValueChange={key => change(key === "custom"
                  ? { custom: true }
                  : { custom: false, label: names.get(key.slice(5)) ?? "" })} />}
              {(field.custom || !names.size) && <input required maxLength={64}
                aria-label={"Custom field name " + (i+1)} placeholder="Field name" value={field.label}
                onChange={e => change({label:e.target.value})}/>}
            </div>
            <button type="button" aria-label={"Remove " + (field.label || "field")} onClick={() => setDraft(draft.filter((_,j) => i !== j))}><X size={16}/></button>
            <input required maxLength={400} aria-label={field.label || "Value"} placeholder="Value" type={shown ? "text" : "password"}
              autoComplete="new-password" value={field.value} onChange={e => change({value:e.target.value})}/>
            <label><input type="checkbox" checked={field.shared} onChange={e => change({shared:e.target.checked})}/> Share with {data.partner}</label>
          </div>;
        })}
        <div className={styles.bar}>
          <button className="soft" type="button" disabled={draft.length >= 60} onClick={() => setDraft([...draft,blank])}><Plus size={15}/> Add field</button>
          <button type="button" onClick={() => { setDraft(undefined); setShown(false); setMessage(""); }}>Cancel</button>
          <button className="primary" type="submit">{busy ? "Saving…" : "Save profile"}</button>
        </div>
      </fieldset>
    </form> : <>
      {fields.map((field,i) => <div className={styles.row} key={i}>
        <div><small>{field.label}</small><strong>{shown ? field.value : "••••••••"}</strong></div>
        {mine && <small>{field.shared ? "Shared with " + data.partner : "Only me"}</small>}
      </div>)}
      {mine ? <button type="button" className="soft" onClick={() => { setDraft(fields.length ? fields : [blank]); setMessage(""); }}>
        {fields.length ? "Edit profile" : "Add profile field"}
      </button> : !fields.length && <p>No details shared yet.</p>}
    </>}
    {message && <p role="status">{message}</p>}
  </div>;
}
