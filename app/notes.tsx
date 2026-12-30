"use client";

import { Check, CloudCheck, CloudOff, Copy, Link2, NotebookPen, Pencil, Plus } from "lucide-react";
import styles from "./notes.module.css";
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";

function subscribe(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener("miaki-notes-draft", callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener("miaki-notes-draft", callback);
  };
}

function noteParts(text: string) {
  return text.split(/(https?:\/\/[^\s<>"']+)/gi).map((part, i) => {
    if (i % 2 === 0) return { text: part };
    const url = part.replace(/[.,!?;:]+$/, "");
    return URL.canParse(url) ? { text: part, url } : { text: part };
  });
}

export default function Notes({ tripId, value, onChange, syncStatus, query = "", clearSearch }: {
  query?: string;
  clearSearch?: () => void;
  tripId: string;
  value: string;
  onChange: (value: string) => void;
  syncStatus: string;
}) {
  const key = `miaki-notes-draft:${tripId || "offline"}`;
  const [localStatus, setLocalStatus] = useState("");
  const draft = useSyncExternalStore(subscribe, () => {
    try { return localStorage.getItem(key); } catch { return null; }
  }, () => null);

  function update(text: string) {
    onChange(text);
    try {
      localStorage.setItem(key, text);
      window.dispatchEvent(new Event("miaki-notes-draft"));
      setLocalStatus("Draft saved in this browser.");
    } catch {
      setLocalStatus("Browser backup unavailable. Keep a copy before leaving.");
    }
  }

  const sharedUnavailable = /unavailable|failed|error|not saved|offline/i.test(syncStatus);
  const [editing, setEditing] = useState(false);
  const [linksOnly, setLinksOnly] = useState(false);
  const [adding, setAdding] = useState(false);
  const [feedback, setFeedback] = useState("");
  const action = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!feedback) return;
    const timer = setTimeout(() => setFeedback(""), 2200);
    return () => clearTimeout(timer);
  }, [feedback]);
  const cursor = useRef(0);
  const editor = useRef<HTMLTextAreaElement>(null);
  const notes = [...value.matchAll(/[^\r\n]+(?:\r?\n(?![ \t]*\r?\n)[^\r\n]+)*/g)].filter(m => m[0].trim());
  const keywords = query.toLowerCase().trim().split(/\s+/);
  const rows = notes.map((note, index) => ({ note, index, parts: noteParts(note[0]) }));
  const linkedCount = rows.filter(row => row.parts.some(part => part.url)).length;
  const canFilter = linkedCount > 0 && linkedCount < rows.length;
  const visible = rows.filter(({ note, parts }) =>
    (!linksOnly || !canFilter || parts.some(part => part.url)) &&
    keywords.every(word => note[0].toLowerCase().includes(word)));
  const text = adding && value.trim() ? value + "\n\n" : value;
  const saved = /^(Saved|Updated)/.test(syncStatus);

  function edit(position?: number) {
    setFeedback("");
    if (position === undefined) {
      setLinksOnly(false);
      if (query) clearSearch?.();
    }
    cursor.current = position ?? value.length + 2;
    setAdding(position === undefined);
    setEditing(true);
  }

  useLayoutEffect(() => {
    const input = editor.current;
    if (!editing || !input) return;
    input.focus();
    input.setSelectionRange(cursor.current, cursor.current);
    if (cursor.current >= input.value.length) input.scrollTop = input.scrollHeight;
  }, [editing]);

  function finish() {
    setEditing(false);
    setAdding(false);
    action.current?.focus();
  }

  return <section className="page trip-notes-page" aria-label="Trip notes">
    <div className={styles.paper}>
      <header className={styles.head}>
        <h1><NotebookPen size={20} aria-hidden="true"/>Trip notes</h1>
        <span className={styles.status} role="status">
          {sharedUnavailable ? <CloudOff size={16}/> : saved ? <CloudCheck size={16}/> : null}
          {sharedUnavailable ? "Not synced" : saved ? "Saved" : syncStatus}
        </span>
        <button type="button" ref={action} onClick={() => editing ? finish() : edit()}>
          {editing ? <><Check size={18} strokeWidth={2.75} style={{ color: "inherit" }} aria-hidden="true"/>Done</> : <><Plus size={16}/>Add note</>}
        </button>
      </header>
      {(sharedUnavailable || localStatus.includes("unavailable")) &&
        <p className={styles.notice} role="status">{sharedUnavailable && "Shared saving unavailable. "}{localStatus}</p>}
      {draft !== null && draft !== value && <div className="notes-recovery">
        <p>A browser draft differs from these notes. Restoring it replaces the editor text.</p>
        <button className="soft" onClick={() => { setAdding(false); update(draft); }}>Restore browser draft</button>
      </div>}
      {!editing && (canFilter || query.trim()) && <div className={styles.filter}>
        <span role="status">{visible.length} {visible.length === 1 ? "note" : "notes"}</span>
        {canFilter && <button type="button" aria-pressed={linksOnly} onClick={() => setLinksOnly(!linksOnly)}>
          <Link2 size={16} aria-hidden="true"/>With links
        </button>}
      </div>}
      {editing ? <div className={styles.editor}>
        <textarea className={styles["mobile-resize-none"]} id="trip-notes-editor" ref={editor} aria-label="Trip notes" name="tripNotes" value={text}
          onChange={event => { setAdding(false); update(event.target.value); }}
          onKeyDown={event => {
            if (!event.nativeEvent.isComposing && (event.key === "Escape" || (event.key === "Enter" && (event.metaKey || event.ctrlKey)))) {
              event.preventDefault();
              finish();
            }
          }}
          aria-describedby="notes-help" placeholder="Write a reminder or paste a link…" rows={8}/>
        <small id="notes-help">Leave a blank line between notes. Changes save automatically.</small>
      </div> : visible.length ? <ul className={styles.list}>
        {visible.map(({ note, index: i, parts }) => <li key={note.index}>
          <div className={styles.body}>{parts.map(({ text, url }, j) =>
            url ? <span key={j}><a href={url} target="_blank" rel="noopener noreferrer">{url}</a>{text.slice(url.length)}</span> : text
          )}</div>
          <div className={styles.tools}>
            <button type="button" aria-label={`Copy note ${i+1}`} title="Copy note" onClick={async () => {
              try {
                await navigator.clipboard.writeText(note[0]);
                setFeedback(`Note ${i+1} copied`);
              } catch { setFeedback("Select the note text to copy it manually."); }
            }}>{feedback === `Note ${i+1} copied` ? <Check size={16}/> : <Copy size={16}/>}</button>
            <button type="button" aria-label={`Edit note ${i+1}`} title="Edit note" onClick={() => edit(note.index)}><Pencil size={16}/></button>
          </div>
        </li>)}
      </ul> : query.trim() ? <div className={styles.noMatches} role="status">
        No matching notes.
        <button type="button" onClick={() => { setLinksOnly(false); clearSearch?.(); }}>Clear filters</button>
      </div> : <button type="button" className={styles.empty} onClick={() => edit()}>Write a reminder or paste a link…</button>}
      <div role="status" className={feedback.endsWith("copied") ? "sr-only" : styles.notice}>{feedback}</div>
    </div>
  </section>;
}
