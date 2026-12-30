import test from "node:test";
import assert from "node:assert/strict";
import { tripTiming, packingLines, expenseCsv } from "../lib/planner-tools.ts";

test("trip timing uses calendar days and handles empty, active and past trips", () => {
  const dates = ["2026-12-31", "2027-01-01", "2027-01-02"];
  assert.equal(tripTiming([], "2026-12-30"), "");
  assert.equal(tripTiming(dates, "2026-12-29"), "Starts in 2 days");
  assert.equal(tripTiming(dates, "2026-12-30"), "Starts tomorrow");
  assert.equal(tripTiming(dates, "2027-01-01"), "Day 2 of 3");
  assert.equal(tripTiming(dates, "2027-01-03"), "Trip complete");
  assert.equal(tripTiming(["2028-03-01"], "2028-02-28"), "Starts in 2 days");
});
test("pasted packing lists skip blank lines and keep quantities and punctuation", () => {
  assert.deepEqual(packingLines("  Jackets (2)\r\n\n Wallet, keys \n"), ["Jackets (2)", "Wallet, keys"]);
  assert.deepEqual(packingLines("\n  "), []);
});
test("expense export keeps pending amounts distinct from zero and escapes spreadsheet input", () => {
  const item = {name:'Ride, "A"', paidBy:1, category:'Transport', splitWith:[1,2], notes:' =1+1'};
  const csv = expenseCsv([null, 0, 10.56].map(amount => ({...item, amount})), id => id === 1 ? "Mia" : "Taiki");
  const rows = csv.split("\r\n");
  assert.equal(rows[1], `"Ride, ""A""","Transport","","Mia","Mia, Taiki","' =1+1"`);
  assert.match(rows[2], /,0\.00,/);
  assert.match(rows[3], /,10\.56,/);
});
