import { renderSessionsAddClientDrawer } from "/ds/src/components/patterns/addClient.js";
import { renderSessionsAddServiceDrawer } from "/ds/src/components/patterns/addService.js";
import {
  renderSessionsClientProfile,
  renderSessionsClientProfileDrawer,
} from "/ds/src/components/patterns/clientProfile.js";
import { renderCalendarBlockEditor } from "/src/pages/calendarBlockedTime.js";
import { renderCalendarClientPicker } from "/src/pages/calendarClientPicker.js";
import { renderSettingsNameFields, renderSettingsPage } from "/src/pages/settingsPage.js";
import { bindShiftTimeMenus, fillRepeatEdit, renderTeamPage } from "/src/pages/teamPage.js";
import {
  renderAddTeamMemberDrawer,
  renderTeamMemberEdit,
  renderTeamMemberProfile,
  renderTeamMemberProfileDrawer,
} from "/src/components/teamMemberProfile.js?v=profile1";
import { TEAM } from "/src/data/team.js";
import { setupScrollCues } from "/src/utils/scrollCue.js?v=teamdock1";

const SAMPLE_CLIENT = {
  name: "Harry Maher",
  email: "harrymaherdesign@gmail.com",
  phone: "+61 461 455 500",
  avatarInitial: "H",
  avatarSrc: "/assets/demo/harry.jpg",
};

export const DRAWER_FRAMES = [
  ["add-client", "Add client"],
  ["add-service", "Add service"],
  ["client-profile", "Client profile"],
  ["add-team", "Add team member"],
  ["team-profile", "Team profile"],
  ["team-edit", "Edit team member"],
  ["shift", "Shift"],
  ["time-off", "Time off"],
  ["repeat", "Repeating shifts"],
  ["blocked", "Blocked time"],
  ["settings", "Settings"],
  ["booking-client", "Select a client"],
  ["booking-add-client", "Booking · add client"],
  ["booking-service", "Booking · select service"],
  ["booking-add-service", "Booking · add service"],
];

function fragment(html) {
  const wrap = document.createElement("div");
  wrap.innerHTML = html;
  return wrap;
}

function take(html, selector) {
  const node = fragment(html).querySelector(selector);
  if (!node) throw new Error(selector);
  node.hidden = false;
  return node;
}

function profileBody(drawer, html) {
  const body = drawer.querySelector("[data-sessions-client-profile-body]");
  body.innerHTML = `<div class="sessions-surface-steps"><div class="sessions-surface-step-panel is-step-active">${html}</div></div>`;
  return drawer;
}

function member() {
  const person = TEAM[0];
  return { ...person, avatarInitial: person.avatarInitial || person.name.slice(0, 1) };
}

function shiftDrawer(timeOff) {
  const drawer = take(renderTeamPage(), "[data-team-shift-edit]");
  drawer.classList.toggle("is-time-off", timeOff);
  const name = member().name;
  drawer.querySelector("[data-shift-edit-title]").textContent = timeOff
    ? `${name}’s time off Mon Nov 30`
    : `${name}’s shift Mon Nov 30`;
  drawer.querySelector("[data-shift-edit-body]").textContent = timeOff
    ? "You are adding time off for this day only."
    : "You are editing this day’s shifts only.";
  drawer.querySelector("[data-shift-edit-duration-label]").textContent = timeOff
    ? "Total time off:"
    : "Total shift duration:";
  const end = drawer.querySelector('[data-shift-time="end"]');
  end.querySelector(".team-shift-edit__time-value").textContent = "7:00 PM";
  end.querySelector("input").value = String(19 * 60);
  end.querySelector(`[data-minutes="${19 * 60}"]`)?.setAttribute("aria-selected", "true");
  return drawer;
}

function fillBlocked(drawer) {
  const options = (labels) => labels.map((label) => `<option>${label}</option>`).join("");
  drawer.querySelector('[name="date"]').innerHTML = options(["Mon 30 Nov"]);
  drawer.querySelector('[name="start"]').innerHTML = options(["10:00 am"]);
  drawer.querySelector('[name="end"]').innerHTML = options(["11:00 am"]);
  drawer.querySelector('[name="staff"]').innerHTML = options([member().name]);
  drawer.querySelector("[data-calendar-block-edit-duration]").textContent = "1 hr duration";
  return drawer;
}

function bookingDrawer(attr) {
  const drawer = take(renderCalendarClientPicker(), "[data-calendar-client-picker]");
  drawer.querySelectorAll(".sessions-surface-step-panel").forEach((panel) => {
    const on = panel.hasAttribute(attr);
    panel.hidden = !on;
    panel.classList.toggle("is-step-active", on);
  });
  return drawer;
}

function drawerFor(id) {
  if (id === "add-client") return take(renderSessionsAddClientDrawer(), "[data-sessions-add-client]");
  if (id === "add-service") return take(renderSessionsAddServiceDrawer(), "[data-sessions-add-service]");
  if (id === "client-profile") {
    return profileBody(take(renderSessionsClientProfileDrawer(), "[data-sessions-client-profile]"), renderSessionsClientProfile({ client: SAMPLE_CLIENT }));
  }
  if (id === "add-team") return take(renderAddTeamMemberDrawer(), "[data-sessions-add-team]");
  if (id === "team-profile") {
    return profileBody(take(renderTeamMemberProfileDrawer(), "[data-sessions-client-profile]"), renderTeamMemberProfile(member()));
  }
  if (id === "team-edit") {
    return profileBody(take(renderTeamMemberProfileDrawer(), "[data-sessions-client-profile]"), renderTeamMemberEdit(member()));
  }
  if (id === "shift") return shiftDrawer(false);
  if (id === "time-off") return shiftDrawer(true);
  if (id === "repeat") {
    const drawer = take(renderTeamPage(), "[data-team-repeat-edit]");
    fillRepeatEdit(drawer, member().name);
    return drawer;
  }
  if (id === "blocked") return fillBlocked(take(renderCalendarBlockEditor(), "[data-calendar-block-edit]"));
  if (id === "settings") {
    const drawer = take(renderSettingsPage(), "[data-sessions-settings-edit]");
    drawer.querySelector("[data-settings-edit-fields]").innerHTML = renderSettingsNameFields();
    return drawer;
  }
  if (id === "booking-client") return bookingDrawer("data-calendar-client-picker-list-panel");
  if (id === "booking-add-client") return bookingDrawer("data-calendar-client-picker-add-panel");
  if (id === "booking-service") return bookingDrawer("data-calendar-booking-service-panel");
  if (id === "booking-add-service") return bookingDrawer("data-calendar-booking-add-service-panel");
  return null;
}

export function mountDrawerFrame(root, id) {
  const drawer = drawerFor(id);
  root.replaceChildren(drawer || document.createTextNode("Unknown slide out"));
  root.addEventListener("submit", (event) => event.preventDefault());
  if (drawer instanceof HTMLElement) bindShiftTimeMenus(drawer);
  setupScrollCues();
}

export function mountDrawerBoard(root) {
  const row = root.querySelector("[data-drawer-board]");
  const buttons = root.querySelectorAll("[data-drawer-mode]");
  const paint = (mode) => {
    const phone = mode === "phone";
    const frameWidth = phone ? 390 : 900;
    const viewWidth = phone ? 390 : 540;
    row.replaceChildren();
    for (const [id, label] of DRAWER_FRAMES) {
      const frame = document.createElement("figure");
      frame.className = "drawer-board__frame";
      const title = document.createElement("figcaption");
      title.textContent = label;
      const clip = document.createElement("div");
      clip.className = "drawer-board__view";
      clip.style.width = `${viewWidth}px`;
      const view = document.createElement("iframe");
      view.title = label;
      view.src = `/drawer-frame.html?id=${id}&v=clientsurf3`;
      view.style.width = `${frameWidth}px`;
      view.style.marginLeft = `${viewWidth - frameWidth}px`;
      clip.append(view);
      frame.append(title, clip);
      row.append(frame);
    }
    buttons.forEach((button) => button.classList.toggle("is-selected", button.dataset.drawerMode === mode));
  };
  buttons.forEach((button) => button.addEventListener("click", () => paint(button.dataset.drawerMode)));
  paint("desktop");
}
