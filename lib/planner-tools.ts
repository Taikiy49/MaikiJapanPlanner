export function tripTiming(dates: string[], today: string) {
  if (!dates.length || !today) return "";
  const position = dates.indexOf(today);
  if (position >= 0) return `Day ${position + 1} of ${dates.length}`;
  if (today > dates[dates.length - 1]) return "Trip complete";
  const days = Math.round((Date.parse(dates[0]) - Date.parse(today)) / 86400000);
  return days === 1 ? "Starts tomorrow" : `Starts in ${days} days`;
}

export function packingLines(input: string) {
  return input.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
}

type Purchase = {
  name: string;
  category: string;
  paidBy: number;
  splitWith: number[];
  amount: number | null;
  notes?: string;
};

export function expenseCsv(items: Purchase[], nameOf: (id: number) => string) {
  // Quote text and keep spreadsheet programs from evaluating user input.
  function cell(value: string | number) {
    if (typeof value === "number") return value.toFixed(2);
    const safe = /^\s*[=+@-]/.test(value) ? "'" + value : value;
    return '"' + safe.replaceAll('"', '""') + '"';
  }
  const rows = items.map(item => [
    item.name, item.category, item.amount ?? "", nameOf(item.paidBy),
    item.splitWith.map(nameOf).join(", "), item.notes || "",
  ]);
  return [["Expense", "Category", "Amount (USD)", "Paid by", "Split with", "Notes"], ...rows]
    .map(row => row.map(cell).join(",")).join("\r\n");
}
