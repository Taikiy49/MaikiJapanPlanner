"use client";

import { useEffect, useState } from "react";
import { Eye, EyeOff, Plus, Trash2 } from "lucide-react";
import type { Field, Owner } from "@/lib/profile";
import { basics, isBasic, profileRows, validBirthday } from "@/lib/profile-basics";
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
  const fields = mine ? profileRows(data.fields, data.owner === "Taiki") : profileRows(data.shared, false).filter(field => field.value);

  const names = new Map<string, string>();
  for (const { label } of [...data.fields, ...data.shared]) {
    const key = label.trim().toLowerCase();
    if (!isBasic(key) && !names.has(key)) names.set(key, label.trim());
  }
  const choices = Array.from(names, ([key, label]) => ({ value: "name:" + key, label }));
  choices.push({ value: "custom", label: "Custom field…" });
  const blank = { label: "", value: "", shared: data.owner === "Taiki" };

  async function save() {
    if (!draft || !data) return;
    if (!validBirthday(draft)) return setMessage("Enter a valid birth month, day and four-digit year, or leave all three blank.");
    const saved = draft.filter((field, i) => i >= basics.length || field.value.trim()).map(({ label, value, shared }) => ({ label: label.trim(), value, shared }));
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
      {draft ? <h3>My profile <small>Share with {data.partner}</small></h3> : [data.owner, data.partner].map(name => <button type="button" key={name}
        className="soft" aria-pressed={mine === (name === data.owner)} disabled={!!draft}
        onClick={() => { setMine(name === data.owner); setShown(false); setMessage(""); }}>
        {name === data.owner ? "My profile" : name + "’s profile"}
      </button>)}
      {(!!fields.length || !!draft) && <button type="button" className="soft" aria-label={shown ? "Hide values" : "Show values"}
        onClick={() => setShown(!shown)}>{shown ? <EyeOff size={17}/> : <Eye size={17}/>}</button>}
    </div>
    {draft ? <form onSubmit={event => { event.preventDefault(); void save(); }} autoComplete="off">
      <fieldset disabled={busy}>
        {[0, 3].map(start => <div key={start} className={styles.basicGroup}>
          <h4>{start ? "Date of birth" : "Full name"}</h4>
          <div className={styles.parts}>
            {draft.slice(start,start+3).map((field, offset) => {
              const index = start + offset;
              const update = (patch: Partial<Field>) => setDraft(draft.map((f,j) => j === index ? {...f,...patch} : f));
              return <div key={field.label}>
                <label className={styles.part}>{start ? ["Month", "Day", "Year"][offset] : field.label}
                  <input name={["given-name","additional-name","family-name","bday-month","bday-day","bday-year"][index]}
                    placeholder={start ? ["MM","DD","YYYY"][offset] : offset === 1 ? "Optional" : field.label}
                    autoComplete="off" type={shown ? "text" : "password"} inputMode={start ? "numeric" : "text"}
                    maxLength={start ? (offset === 2 ? 4 : 2) : 400} value={field.value}
                    onChange={e => update({value:e.target.value})}/>
                </label>
                <label className={styles.share}>
                  <input type="checkbox" role="switch" aria-label={"Share " + field.label + " with " + data.partner}
                    checked={field.shared} onChange={e => update({shared:e.target.checked})}/>
                  <span>Share</span>
                </label>
              </div>;
            })}
          </div>
        </div>)}
        {draft.length > basics.length && <div className={styles.columns} aria-hidden="true"><span>Field</span><span>Value</span><span>Share with {data.partner}</span></div>}
        {draft.slice(basics.length).map((field, offset) => {
          const i = offset + basics.length;
          const change = (patch: Partial<DraftField>) => setDraft(draft.map((f,j) => i === j ? {...f,...patch} : f));
          return <div key={i} className={styles.entry}>
            <div className={styles.name}>
              {names.size > 0 && (field.custom || !isBasic(field.label)) && <Dropdown label={"Field name " + (i+1)} options={choices}
                placeholder="Choose a field" disabled={busy} required
                value={field.custom ? "custom" : field.label ? "name:" + field.label.trim().toLowerCase() : ""}
                onValueChange={key => change(key === "custom"
                  ? { custom: true }
                  : { custom: false, label: names.get(key.slice(5)) ?? "" })} />}
              {(field.custom || !names.size || isBasic(field.label)) && <input required maxLength={64}
                aria-label={"Custom field name " + (i+1)} placeholder="Field name" value={field.label}
                onChange={e => change({label:e.target.value})}/>}
            </div>
            <input required maxLength={400} aria-label={field.label || "Value"} placeholder="Value" type={shown ? "text" : "password"}
              autoComplete="new-password" value={field.value} onChange={e => change({value:e.target.value})}/>
            <label className={styles.share}>
              <input type="checkbox" role="switch" aria-label={"Share " + (field.label || "field " + (i+1)) + " with " + data.partner}
                checked={field.shared} onChange={e => change({shared:e.target.checked})}/>
              <span>Share with {data.partner}</span>
            </label>
            <button className={styles.remove} type="button" aria-label={"Remove " + (field.label || "field")} onClick={() => setDraft(draft.filter((_,j) => i !== j))}><Trash2 size={16}/></button>
          </div>;
        })}
        <div className={styles.actions}>
          <button className={styles.add} type="button" disabled={draft.length >= 66} onClick={() => setDraft([...draft,blank])}><Plus size={15}/> Add field</button>
          <button className={styles.cancel} type="button" onClick={() => { setDraft(undefined); setShown(false); setMessage(""); }}>Cancel</button>
          <button className="primary" type="submit">{busy ? "Saving…" : "Save profile"}</button>
        </div>
      </fieldset>
    </form> : <>
      {fields.map((field,i) => <div className={styles.row} key={i}>
        <div><small>{field.label}</small><strong>{!field.value ? "Not set" : shown ? field.value : "••••••••"}</strong></div>
        {mine && field.value && <small>{field.shared ? "Shared with " + data.partner : "Only me"}</small>}
      </div>)}
      {mine ? <button type="button" className="soft" onClick={() => { setDraft(fields); setMessage(""); }}>
        Edit profile
      </button> : !fields.length && <p>No details shared yet.</p>}
    </>}
    {message && <p role="status">{message}</p>}
  </div>;
}
