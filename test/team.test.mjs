import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test, { beforeEach } from "node:test";

// Resolve the same public paths as the app without starting a web server.
registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith("/src/")) return next(new URL(`..${specifier}`, import.meta.url).href, context);
    if (specifier.startsWith("/ds/")) return next(new URL(`../vendor${specifier}`, import.meta.url).href, context);
    return next(specifier, context);
  },
});

const storage = new Map();
const events = new EventTarget();
globalThis.addEventListener = events.addEventListener.bind(events);
globalThis.dispatchEvent = events.dispatchEvent.bind(events);
globalThis.location = { hostname: "localhost" };
Object.defineProperty(globalThis, "localStorage", { value: {
  getItem: (key) => storage.get(key) ?? null,
  setItem: (key, value) => storage.set(key, value),
  removeItem: (key) => storage.delete(key),
  get length() { return storage.size; },
  key: (i) => [...storage.keys()][i],
} });

const requests = [];
const replies = [];
globalThis.fetch = async (url, options) => {
  requests.push({ ...options, url, body: options.body && JSON.parse(options.body) });
  assert.ok(replies.length, `Unexpected request: ${url}`);
  const next = await replies.shift();
  if (next instanceof Error) throw next;
  return Response.json(next);
};

const { TEAM, appendTeamMember, listTeam, loadShopTeam, saveShiftDay, updateTeamMember } = await import("../src/data/team.js");
const { loadShiftWeek, memberColor, memberWeekMinutes, memberWeekRanges } = await import("../src/pages/shiftStore.js");
const shop = { id: "shop-a" };
const staff = {
  id: "m1", name: "Harry Maher", phone: "+61 400", color: "#ACBDEF", avatar_url: "data:image/jpeg;base64,abc",
  staff_shifts: [{ weekday: 0, kind: "shift", start_minutes: 555, end_minutes: 615 }],
};

function signIn() {
  storage.set("sessions.auth", JSON.stringify({ accessToken: "test", expiresAt: Date.now() + 3600000 }));
  storage.set("sessions.tenant.id", shop.id);
}

beforeEach(async () => {
  storage.clear();
  requests.length = replies.length = 0;
  await loadShopTeam();
});

test("demo edits, new staff, distinct colors and renamed schedules survive reload", async () => {
  const team = TEAM;
  const person = await appendTeamMember({ name: "New Person", avatarSrc: "data:image/jpeg;base64,abc" });
  assert.equal(team.length, 4);
  const shift = { kind: "time-off", start: 680, end: 755 };
  await saveShiftDay(person.name, 3, shift);
  await updateTeamMember({ name: "Renamed Person", email: "updated@example.com" }, person);
  await updateTeamMember({ name: "New Owner" }, TEAM[0]);
  assert.equal(await loadShopTeam(), team);
  assert.equal(listTeam()[0].name, "New Owner");
  assert.equal(TEAM[3].email, "updated@example.com");
  assert.equal(TEAM[3].avatarSrc, person.avatarSrc);
  assert.equal(TEAM[3].avatarInitial, "R");
  assert.equal(memberColor("Renamed Person"), person.color);
  assert.equal(new Set(TEAM.map(({ name }) => memberColor(name))).size, 4);
  assert.deepEqual(loadShiftWeek()["Renamed Person"][3], shift);
  assert.equal(loadShiftWeek()["New Person"], undefined);
  assert.equal(memberWeekMinutes("New Owner"), 6 * 540);
  assert.equal(requests.length, 0);
});

test("older demo members without a saved week can be scheduled and keep their custom colors", async () => {
  storage.set("sessions.team", JSON.stringify([{ name: "Casey", color: "#db783e" }, { name: "Pat" }]));
  await loadShopTeam();
  assert.equal(memberColor("Casey"), "#db783e");
  assert.notEqual(memberColor("Pat"), memberColor("Casey"));
  assert.equal(loadShiftWeek().Casey.length, 7);
  await saveShiftDay("Casey", 0, { kind: "closed" });
  await loadShopTeam();
  assert.equal(memberWeekMinutes("Casey"), 5 * 540);
  assert.equal(memberWeekMinutes("Pat"), 6 * 540);
});

test("the team page renders saved profiles and actual shift totals on desktop and mobile", async () => {
  const { renderTeamPage } = await import("../src/pages/teamPage.js");
  await updateTeamMember({ name: "Renamed Owner" }, TEAM[0]);
  await saveShiftDay("Renamed Owner", 0, { kind: "closed" });
  const markup = renderTeamPage();
  assert.equal(markup.match(/data-shift-member="Renamed Owner"/g)?.length, 2);
  assert.doesNotMatch(markup, /Harry Maher/);
  assert.match(markup, /team-shifts__total">45h/);
  assert.match(markup, /team-shifts__hours">18h/);
  assert.match(markup, /team-shifts__hours">27h/);
});

test("profiles group only consecutive matching hours and preserve time off and totals", async () => {
  const { renderTeamMemberProfile } = await import("../src/components/teamMemberProfile.js");
  const member = TEAM[0];
  const html = renderTeamMemberProfile(member);
  assert.match(html, /54h scheduled/);
  assert.match(html, /Mon–Sat/);
  assert.equal(html.match(/10am – 7pm/g)?.length, 1);
  assert.match(html, /Sun<\/span>.*Not working/);
  assert.match(html, /data-sessions-team-profile-shifts/);
  assert.match(html, /<option value="#a5bc9f" selected>Sage/);
  await saveShiftDay(member.name, 2, { kind: "time-off", start: 735, end: 810 });
  await saveShiftDay(member.name, 5, { kind: "shift", start: 555, end: 1035 });
  assert.deepEqual(memberWeekRanges(member.name), [
    { start: "Mon", end: "Tue", label: "10am – 7pm" },
    { start: "Wed", end: "Wed", label: "Time off · 12:15pm – 1:30pm" },
    { start: "Thu", end: "Fri", label: "10am – 7pm" },
    { start: "Sat", end: "Sat", label: "9:15am – 5:15pm" },
    { start: "Sun", end: "Sun", label: "Not working" },
  ]);
  assert.match(renderTeamMemberProfile(member), /44h scheduled/);
});

test("calendar colour selection rolls back on failure and persists after retry", async (t) => {
  const { setupTeamMemberProfiles, renderTeamMemberProfile } = await import("../src/components/teamMemberProfile.js");
  const handlers = {};
  const error = { hidden: true };
  const select = {
    closest: () => select,
    parentElement: { style: { setProperty: (_, value) => { select.swatch = value; } } },
  };
  const root = {
    dataset: {},
    addEventListener: (type, listener) => { handlers[type] = listener; },
    querySelector: (selector) => ({ "[data-team-colour]": select, "[data-team-colour-error]": error })[selector],
    querySelectorAll: () => [],
  };
  globalThis.document = { body: { classList: { remove() {} } } };
  t.after(() => { delete globalThis.document; });
  let published;
  setupTeamMemberProfiles(root, { members: TEAM, onColorUpdated: (member) => { published = member; } });
  const member = TEAM[0];
  const row = { querySelector: () => ({ textContent: member.name }) };
  handlers.click({ target: { closest: (selector) => selector.startsWith(".sessions-team-list__row:") ? row : null } });
  t.mock.method(localStorage, "setItem", () => { throw new Error("Storage full"); }, { times: 1 });
  select.value = "#b08ae6";
  await handlers.change({ target: select });
  assert.equal(select.value, "#a5bc9f");
  assert.equal(select.swatch, select.value);
  assert.equal(select.disabled, false);
  assert.equal(error.hidden, false);
  assert.equal(published, undefined);
  select.value = "#b08ae6";
  await handlers.change({ target: select });
  assert.equal(error.hidden, true);
  assert.equal(published.color, "#b08ae6");
  assert.equal(select.swatch, published.color);
  await loadShopTeam();
  assert.deepEqual(TEAM[0], { ...member, color: "#b08ae6" });
  assert.match(renderTeamMemberProfile(TEAM[0]), /<option value="#b08ae6" selected>Violet/);
});

test("duplicates, empty names and failed local storage never publish a draft", async (t) => {
  await assert.rejects(appendTeamMember({ name: " harry   MAHER " }), /already exists/);
  await assert.rejects(updateTeamMember({ name: "kale emery" }, TEAM[0]), /already exists/);
  await assert.rejects(updateTeamMember({ name: "  " }, TEAM[0]), /name/);
  t.mock.method(localStorage, "setItem", (key, value) => {
    if (key === "sessions.shifts") throw new Error("Storage full");
    storage.set(key, value);
  });
  await assert.rejects(appendTeamMember({ name: "Rejected" }), /Storage full/);
  assert.equal(TEAM.length, 3);
  assert.equal(storage.has("sessions.team"), false);
});

test("signed-in localhost uses shop data, real photos and confirmed staff and shift responses", async () => {
  signIn();
  storage.set("sessions.team::shop-a", JSON.stringify([{ name: "Local" }]));
  storage.set("sessions.shifts::shop-a", JSON.stringify({ Local: [] }));
  const before = new Map(storage);
  assert.deepEqual(listTeam(), []);
  assert.deepEqual(loadShiftWeek(), {});
  replies.push([shop], [staff, { id: "m2", name: "Kale Emery", avatar_url: null }]);
  await loadShopTeam();
  assert.match(requests[1].url, /color,avatar_url/);
  assert.match(requests[1].url, /business_id=eq.shop-a/);
  assert.equal(TEAM[0].avatarSrc, staff.avatar_url);
  assert.equal(TEAM[1].avatarSrc, "");
  assert.equal(memberColor(staff.name), "#acbdef");
  assert.equal(loadShiftWeek().Local, undefined);

  replies.push([{ id: "m3", name: "Confirmed", color: "#ABCDEF", avatar_url: null }]);
  const added = await appendTeamMember({ name: "Draft", color: "var(--green-300)" });
  const post = requests.at(-1);
  assert.equal(post.method, "POST");
  assert.equal(post.body.business_id, shop.id);
  assert.match(post.body.color, /^#[0-9a-f]{6}$/);
  assert.equal(added.color, "#abcdef");
  assert.equal(TEAM[2].name, "Confirmed");
  assert.equal(loadShiftWeek().Confirmed.length, 7);

  replies.push([{ ...staff, name: "Confirmed rename", phone: null, color: "#112233" }]);
  const edited = await updateTeamMember({ name: "Rename", phone: "" }, TEAM[0]);
  const patch = requests.at(-1);
  assert.equal(patch.method, "PATCH");
  assert.match(patch.url, /id=eq.m1&business_id=eq.shop-a/);
  assert.equal(patch.body.phone, null);
  assert.equal(patch.body.avatar_url, staff.avatar_url);
  assert.equal(patch.body.color, "#acbdef");
  assert.equal(edited.name, "Confirmed rename");
  assert.equal(memberColor(edited.name), "#112233");
  assert.equal(loadShiftWeek()[staff.name], undefined);
  assert.equal(loadShiftWeek()[edited.name][0].start, 555);
  replies.push([{ staff_id: staff.id, weekday: 0, kind: "shift", start_minutes: 630, end_minutes: 900 }]);
  const saved = await saveShiftDay(edited.name, 0, { kind: "shift", start: 620, end: 900 });
  assert.equal(saved.start, 630);
  assert.deepEqual(loadShiftWeek()[edited.name][0], saved);
  assert.deepEqual(storage, before);
});

test("missing or rejected responses leave remote roster and week unchanged", async () => {
  signIn();
  replies.push([shop], [staff], [], new Error("Not saved"), [], []);
  await loadShopTeam();
  const original = structuredClone(TEAM);
  await assert.rejects(updateTeamMember({ name: "Draft" }, TEAM[0]), /confirm/);
  await assert.rejects(updateTeamMember({ name: "Draft" }, TEAM[0]), /Not saved/);
  await assert.rejects(appendTeamMember({ name: "Other" }), /confirm/);
  await assert.rejects(saveShiftDay(staff.name, 0, { kind: "closed" }), /confirm/);
  assert.deepEqual(TEAM, original);
  assert.equal(loadShiftWeek()[staff.name][0].start, 555);
});

test("no shop or failed load never exposes demo rows or permits local writes", async () => {
  signIn();
  replies.push([], [shop], new Error("Offline"));
  assert.deepEqual(await loadShopTeam(), []);
  await assert.rejects(appendTeamMember({ name: "Other" }), /Reload/);
  await assert.rejects(loadShopTeam(), /Offline/);
  assert.deepEqual(TEAM, []);
  assert.deepEqual(loadShiftWeek(), {});
  await assert.rejects(saveShiftDay(staff.name, 0, { kind: "closed" }), /Reload/);
  assert.equal(storage.size, 2);
});

test("an in-flight duplicate is rejected and a shop change discards stale replies", async () => {
  signIn();
  const pending = Promise.withResolvers();
  replies.push([shop], [], pending.promise);
  await loadShopTeam();
  const save = appendTeamMember({ name: "Pat" });
  await assert.rejects(appendTeamMember({ name: "pat" }), /already exists/);
  storage.set("sessions.tenant.id", "shop-b");
  dispatchEvent(new CustomEvent("sessions:tenant-changed"));
  pending.resolve([{ id: "m4", name: "Pat" }]);
  await assert.rejects(save, /Reload/);
  assert.deepEqual(TEAM, []);
  assert.deepEqual(loadShiftWeek(), {});
});

test("edit form shows a failed save and repaints only the confirmed response", async (t) => {
  const { setupTeamMemberProfiles, renderAddTeamMemberDrawer, renderTeamMemberEdit } = await import("../src/components/teamMemberProfile.js");
  signIn();
  replies.push([shop], [staff], [], [{ ...staff, name: "Saved name", phone: null }]);
  await loadShopTeam();
  for (const markup of [renderAddTeamMemberDrawer(), renderTeamMemberEdit(TEAM[0])]) {
    assert.match(markup, /name="role"/);
    assert.match(markup, /role="alert" data-team-error/);
  }

  const handlers = {};
  const error = { hidden: true, scrollIntoView() {} };
  const button = {};
  const root = {
    dataset: {},
    addEventListener: (type, listener) => { handlers[type] = listener; },
    querySelector: (selector) => selector.startsWith("button[form=") ? button : null,
    querySelectorAll: () => [],
  };
  globalThis.document = { body: { classList: { remove() {} } } };
  const FormData = globalThis.FormData;
  t.after(() => { globalThis.FormData = FormData; delete globalThis.document; });
  globalThis.FormData = class extends Map {
    constructor() { super([["firstName", "Draft"], ["role", "No Access"], ["phone", ""]]); }
  };
  let published;
  setupTeamMemberProfiles(root, { members: TEAM, onUpdated: (member) => { published = member; } });
  const row = { querySelector: () => ({ textContent: staff.name }) };
  handlers.click({ target: { closest: (selector) => selector.startsWith(".sessions-team-list__row:") ? row : null } });
  const form = {
    dataset: {}, id: "sessions-edit-team-form", parentElement: root,
    closest: () => form, hasAttribute: () => true, querySelector: () => error,
  };
  const submit = () => handlers.submit({ target: form, preventDefault() {} });
  await submit();
  assert.equal(error.hidden, false);
  assert.match(error.textContent, /confirm/);
  assert.equal(button.disabled, false);
  assert.equal(published, undefined);
  assert.equal(TEAM[0].name, staff.name);
  const retry = submit();
  assert.equal(button.disabled, true);
  await retry;
  assert.equal(error.hidden, true);
  assert.equal(published.name, "Saved name");
  assert.equal(requests.at(-1).body.phone, null);
  assert.equal(published, TEAM[0]);
});
