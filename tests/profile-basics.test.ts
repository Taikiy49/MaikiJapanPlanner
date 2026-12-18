import test from "node:test";
import assert from "node:assert/strict";
import { profileRows, validBirthday } from "../lib/profile-basics.ts";

test("empty profiles start with six blank fields", () => {
  const rows = profileRows([], false);
  assert.equal(rows.length, 6);
  assert.ok(rows.every(f => !f.shared && !f.value));
  assert.ok(validBirthday(rows));
});
test("split legacy values without changing visibility or custom fields", () => {
  const extra = { label: "Airline", value: "ABC", shared: false };
  const rows = profileRows([{label:"Full name", value:"Lee Grace Ann Chen", shared:false},
    {label:"Date of birth", value:"February 29, 2004", shared:true}, extra], true);
  assert.deepEqual(rows.map(f => f.value), ["Lee","Grace Ann","Chen","2","29","2004","ABC"]);
  assert.ok(rows.slice(0,3).every(f => !f.shared));
  assert.ok(validBirthday(rows));
  assert.deepEqual(profileRows(rows,true),rows);
  rows[5].value = "2003";
  assert.ok(!validBirthday(rows));
  rows[5].value = "";
  assert.ok(!validBirthday(rows));
});

test("profiles combine name and birthday and preserve loyalty numbers", async () => {
  const {profileSummary, travelerRows} = await import("../lib/profile-basics.ts");
  const rows = travelerRows(["Sam Rivera","April 9, 2004","00123"].map((value,i)=>({
    label:["Full name","Date of birth","Delta SkyMiles"][i], value, shared:true
  })));
  assert.deepEqual(profileSummary(rows,"Sam").map(f=>f.value),["Sam Rivera","April 9, 2004","00123","",""]);
  assert.equal(travelerRows([]).length,9);
});
