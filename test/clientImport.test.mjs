import assert from "node:assert/strict";
import test from "node:test";
import { clientImportKey, parseClientsCsv } from "../src/data/clientImport.js";

test("parses named CSV headers and quoted commas", () => {
  const rows = parseClientsCsv(`Client name,Email,Mobile number
"Bell, Marcus",marcus@sessions.com,+61 411223344
Sofia Reyes,sofia@sessions.com,
`);
  assert.deepEqual(rows, [
    { name: "Bell, Marcus", email: "marcus@sessions.com", phone: "+61 411223344" },
    { name: "Sofia Reyes", email: "sofia@sessions.com", phone: "" },
  ]);
});

test("joins first and last name columns", () => {
  const rows = parseClientsCsv(`First Name,Last Name,Email
Ava,Nguyen,ava@sessions.com
`);
  assert.deepEqual(rows, [{ name: "Ava Nguyen", email: "ava@sessions.com", phone: "" }]);
});

test("falls back to name, email, phone columns", () => {
  const rows = parseClientsCsv(`Priya Shah,priya@sessions.com,+61 477889900
`);
  assert.deepEqual(rows, [{ name: "Priya Shah", email: "priya@sessions.com", phone: "+61 477889900" }]);
});

test("matches existing clients by email before phone or name", () => {
  assert.equal(clientImportKey({ name: "Marcus Bell", email: "Marcus@Sessions.com", phone: "+61 411223344" }), "email:marcus@sessions.com");
  assert.equal(clientImportKey({ name: "Marcus Bell", email: "", phone: "+61 411 223 344" }), "phone:61411223344");
});
