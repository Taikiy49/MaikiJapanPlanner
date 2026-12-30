import test from "node:test";
import assert from "node:assert/strict";
import { tripCheck } from "../lib/trip-check.ts";

const date = "2026-12-22";
const flight = { date, title: "LAS to LAX", time: "09:44", arrivalTime: "10:59" };
const park = { date, title: "Downtown Disney", time: "11:00" };
const check = (time: string) => tripCheck("Find schedule problems", {plans:[{...park,time}], reservations:[flight]})!;
test("schedule catches tight transfers, conflicts and simultaneous starts", () => {
  assert.match(check("11:00"), /Only 1 min.*LAS to LAX.*Downtown Disney/);
  assert.match(check("10:30"), /Overlap/);
  assert.match(check("09:44"), /Same start/);
  assert.match(check("11:29"), /No overlaps/);
});
test("midnight and unscheduled items", () => {
  assert.match(tripCheck("Find schedule problems", {plans:[{...park,time:"23:00",endTime:"00:30"},{...flight,date:"2026-12-23",time:"00:15"}]})!, /Overlap/);
  assert.match(tripCheck("Find schedule problems", {plans:[{...park,hoursPending:true}]})!, /No timed/);
});
test("other presets and unsupported questions", () => {
  const context = {today:date, plans:[park],reservations:[flight],packing:{total:1,packed:0,remaining:["Cable"]}};
  assert.match(tripCheck("Make today easier",context)!, /LAS to LAX.*\n.*Downtown Disney/);
  assert.match(tripCheck("Check our bookings",context)!, /LAS to LAX/);
  assert.match(tripCheck("What am I forgetting?",context)!, /Cable/);
  assert.equal(tripCheck("Where should I eat?",context), undefined);
});
