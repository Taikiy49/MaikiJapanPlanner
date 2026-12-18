import type { Field } from "./profile";

export const basics = ["First name", "Middle name", "Last name", "Birth month", "Birth day", "Birth year"];
export const months = "January February March April May June July August September October November December".split(" ");

function birthday(value: string) {
  const iso = value.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (iso) return [iso[2], iso[3], iso[1]];
  const parts = value.split(/[,\s/.-]+/);
  if (parts.length !== 3 || !/^\d{4}$/.test(parts[2])) return;
  const month = months.findIndex(m => m.toLowerCase() === parts[0].toLowerCase());
  if (month >= 0) parts[0] = String(month + 1);
  if (parts.every(p => /^\d+$/.test(p))) return parts;
}

export function isBasic(label: string) {
  return [...basics, "Full name", "Date of birth", "Birthday"].some(name => name.toLowerCase() === label.trim().toLowerCase());
}

export function profileRows(fields: Field[], shared: boolean) {
  const rows = basics.map(label => ({ label, value: "", shared }));
  const extra: Field[] = [];
  for (const field of fields) {
    const key = field.label.trim().toLowerCase();
    const index = basics.findIndex(label => label.toLowerCase() === key);
    let start = index;
    let values = [field.value];
    if (key === "full name") {
      const parts = field.value.trim().split(/\s+/);
      const first = parts.shift()!;
      const last = parts.pop() || "";
      values = [first, parts.join(" "), last];
      start = 0;
    } else if (key === "date of birth" || key === "birthday") {
      const parsed = birthday(field.value.trim());
      if (parsed) { start = 3; values = parsed; }
    }
    if (start < 0 || values.some((_, i) => rows[start+i].value)) {
      extra.push(field);
      continue;
    }
    values.forEach((value, i) => { rows[start+i] = { ...rows[start+i], value, shared: field.shared }; });
  }
  return [...rows, ...extra];
}

export function validBirthday(rows: Field[]) {
  const parts = rows.slice(3,6).map(f => f.value.trim());
  if (parts.every(v => !v)) return true;
  if (!/^\d{4}$/.test(parts[2]) || !parts.slice(0,2).every(v => /^\d{1,2}$/.test(v))) return false;
  const [m,d,y] = parts.map(Number);
  const date = new Date(y,m-1,d);
  return date <= new Date() && date.getFullYear() === y && date.getMonth() === m-1 && date.getDate() === d;
}

export const loyalty = ["Delta SkyMiles", "Southwest Rapid Rewards", "Atmos Rewards"];
export const fixedCount = basics.length + loyalty.length;

export function travelerRows(fields: Field[]) {
  const rows = profileRows(fields, true);
  const extras = rows.splice(basics.length);
  for (const label of loyalty) {
    const i = extras.findIndex(f => f.label.trim().toLowerCase() === label.toLowerCase());
    rows.push(i < 0 ? { label, value: "", shared: true } : extras.splice(i, 1)[0]);
  }
  return [...rows, ...extras];
}

export function profileSummary(rows: Field[], fallback: string) {
  const name = rows.slice(0,3).map(f => f.value).filter(Boolean).join(" ");
  const [month,day,year] = rows.slice(3,6).map(f => f.value);
  const date = month && day && year ? months[Number(month)-1] + " " + Number(day) + ", " + year : "";
  return [{label:"Full name", value:name || fallback}, {label:"Date of birth", value:date}, ...rows.slice(6)];
}
