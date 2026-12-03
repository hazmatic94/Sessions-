import { renderSessionsAvatarEdit, setupSessionsAvatarEdits } from "/ds/src/components/avatar/avatar.js";
import { renderGhostButton, renderSecondaryButton, renderSessionsButton } from "/ds/src/components/button/button.js";
import { renderSessionsClientCard } from "/ds/src/components/cards/clientCard.js";
import { renderSessionsClientForm, syncSessionsAddClientScrollCues } from "/ds/src/components/patterns/addClient.js?v=slide1";
import { sessionsAsset } from "/ds/src/assetBase.js";
import { renderSessionsPageHeader } from "/ds/src/components/patterns/pageHeader.js";
import { setSessionsSurfaceDrawerOpen } from "/src/utils/surfaceDrawer.js?v=slide1";
import { appendTeamMember } from "/src/data/team.js?v=add1";
import {
  formatShiftWeekTotal,
  memberColor,
  memberWeekDays,
  memberWeekMinutes,
  tintMemberAvatar,
} from "/src/pages/shiftStore.js";
import { prefersReducedSurfaceMotion, runSurfaceStepTransition } from "/ds/src/components/patterns/surfaceSteps.js";
import { renderSessionsSurface } from "/ds/src/components/patterns/surface.js";
import { escapeHtml } from "/ds/src/utils.js";

function splitName(name = "") {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return { firstName: parts[0] || "", lastName: parts.slice(1).join(" ") };
}

function splitPhone(phone = "") {
  const match = phone.trim().match(/^(\+\d+)\s*(.*)$/);
  if (!match) return { countryCode: "+61", phone: phone.trim() };
  return { countryCode: match[1], phone: match[2] };
}

const TEAM_PERMISSION_ROLES = ["Workspace Owner", "No Access"];

const ROLE_HINTS = {
  "Workspace Owner": "Full access to workspace settings and team.",
  "No Access": "Cannot manage bookings or team settings.",
};

function teamRoleLabel(role = "") {
  return role === "Workspace Owner" ? "Workspace Owner" : "No Access";
}

function renderTeamProfileMeta(member) {
  const role = teamRoleLabel(member.role);
  const hint = ROLE_HINTS[role];
  const colour = member.color || memberColor(member.name);

  return `<dl class="sessions-client-profile__list sessions-team-profile__meta"><div class="sessions-team-profile__fact"><dt>Phone</dt><dd>${escapeHtml(member.phone || "—")}</dd></div><div class="sessions-team-profile__fact"><dt>Permission</dt><dd><span class="sessions-team-profile__role">${escapeHtml(role)}</span>${hint ? `<span class="sessions-team-profile__hint">${escapeHtml(hint)}</span>` : ""}</dd></div><div class="sessions-team-profile__fact sessions-team-profile__fact--colour"><dt>Calendar colour</dt><dd><span class="sessions-team-profile__colour" style="--sessions-team-colour: ${escapeHtml(colour)}" role="img" aria-label="Calendar colour"></span></dd></div></dl>`;
}

function renderTeamProfileSchedule(member) {
  const days = memberWeekDays(member.name);
  const total = formatShiftWeekTotal(memberWeekMinutes(member.name));
  const rows = days
    .map(
      (row) =>
        `<li class="sessions-team-profile__day"><span class="sessions-team-profile__day-name">${escapeHtml(row.day)}</span><span class="sessions-team-profile__day-hours">${escapeHtml(row.label)}</span></li>`,
    )
    .join("");
  const viewShifts = renderSecondaryButton({ label: "View shifts", fullWidth: true }).replace(
    "<button ",
    '<button type="button" data-sessions-team-profile-shifts ',
  );

  return `<section class="sessions-client-profile__list sessions-team-profile__schedule" aria-labelledby="sessions-team-profile-schedule-title"><div class="sessions-team-profile__schedule-head"><h2 class="sessions-team-profile__schedule-title" id="sessions-team-profile-schedule-title">This week</h2><p class="sessions-team-profile__schedule-total">${escapeHtml(total)} scheduled</p></div><ul class="sessions-team-profile__days">${rows}</ul><div class="sessions-team-profile__schedule-action">${viewShifts}</div></section>`;
}

function switchToTeamShifts(root, memberName = "") {
  const page = root.querySelector(".team-page");
  if (!page) return;
  page.dataset.teamView = "shifts";
  page.querySelectorAll("[data-team-panel]").forEach((panel) => {
    panel.hidden = panel.dataset.teamPanel !== "shifts";
  });
  page.querySelector(":scope > .sessions-filter-bar")?.setAttribute("hidden", "");
  page.querySelector(".sessions-page-header__title").textContent = "Scheduled shifts";
  page.querySelector(".sessions-page-header__body").textContent = "Set when your team can be booked.";
  const toggle = page.querySelector("[data-team-view-toggle] .sessions-button__label");
  if (toggle) toggle.textContent = "Team";
  if (!memberName) return;
  const item = root.querySelector(`.team-shifts-mobile__item[data-shift-member="${CSS.escape(memberName)}"]`);
  if (!item) return;
  root.querySelectorAll(".team-shifts-mobile__item.is-open").forEach((other) => {
    other.classList.remove("is-open");
    const panel = other.querySelector(".team-shifts-mobile__panel");
    if (panel) panel.hidden = true;
    other.querySelector(".team-shifts-mobile__trigger")?.setAttribute("aria-expanded", "false");
  });
  const panel = item.querySelector(".team-shifts-mobile__panel");
  if (!panel) return;
  panel.hidden = false;
  item.classList.add("is-open");
  item.querySelector(".team-shifts-mobile__trigger")?.setAttribute("aria-expanded", "true");
  item.scrollIntoView({ block: "nearest", behavior: "smooth" });
}

function renderRoleSelect(selected = "", id = "edit-team-role") {
  const value = TEAM_PERMISSION_ROLES.includes(selected) ? selected : TEAM_PERMISSION_ROLES[0];
  const options = TEAM_PERMISSION_ROLES.map(
    (role) => `<option value="${escapeHtml(role)}"${role === value ? " selected" : ""}>${escapeHtml(role)}</option>`,
  ).join("");

  return `<label class="sessions-input sessions-input--full-width sessions-team-profile__role-select"><span class="sessions-input__label">Permission role</span><span class="sessions-input__control"><select class="sessions-input__field" name="role" id="${escapeHtml(id)}" aria-label="Permission role">${options}</select></span></label>`;
}

function renderTeamMemberForm(member, ids = {}) {
  const { firstName, lastName } = splitName(member.name);
  const { countryCode, phone } = splitPhone(member.phone || "");
  const idPrefix = ids.idPrefix || "edit-team";
  const roleField = renderRoleSelect(member.role, `${idPrefix}-role`);
  const base = renderSessionsClientForm({
    idPrefix,
    formId: ids.formId || "sessions-edit-team-form",
    formAttribute: ids.formAttribute || "data-sessions-edit-team-form",
    firstName,
    lastName,
    email: member.email,
    phone,
    countryCode,
    note: "",
  });

  return base.replace(/<label class="sessions-input sessions-input--multiline[\s\S]*?<\/label>\s*/, roleField);
}

export function renderTeamMemberEdit(member) {
  const back = renderGhostButton({
    label: "Back",
    icon: "chevron-left",
    className: "sessions-client-edit__back",
  }).replace("<button ", '<button data-sessions-edit-team-cancel ');
  const close = renderGhostButton({
    icon: "close",
    ariaLabel: "Close team member profile",
    className: "sessions-client-profile__close",
  }).replace("<button ", '<button data-sessions-client-profile-close ');
  const cancel = renderSessionsButton({
    variant: "secondary",
    label: "Cancel",
  }).replace("<button ", '<button data-sessions-edit-team-cancel ');
  const save = renderSessionsButton({
    variant: "primary",
    label: "Save",
    type: "submit",
  }).replace("<button ", '<button form="sessions-edit-team-form" ');

  return `<div class="sessions-client-edit" data-sessions-edit-team><div class="sessions-notifications sessions-surface-step"><div class="sessions-client-edit__nav">${back}${close}</div>${renderSessionsAvatarEdit({
    src: member.avatarSrc,
    name: member.name,
    initial: member.avatarInitial || member.name,
    size: "large",
  })}${renderTeamMemberForm(member)}<div class="sessions-client-edit__actions">${cancel}${save}</div></div></div>`;
}

function renderProfileNav() {
  const back = renderGhostButton({
    label: "Back",
    icon: "chevron-left",
    className: "sessions-client-profile__back",
  }).replace("<button ", '<button data-sessions-client-profile-close ');
  const close = renderGhostButton({
    icon: "close",
    ariaLabel: "Close team member profile",
    className: "sessions-client-profile__close",
  }).replace("<button ", '<button data-sessions-client-profile-close ');

  return `<div class="sessions-client-profile__nav">${back}${close}</div>`;
}

export function renderTeamMemberProfile(member) {
  const card = renderSessionsClientCard({
    name: member.name,
    email: member.email,
    avatarSrc: member.avatarSrc,
    avatarInitial: member.avatarInitial,
    showActions: false,
    editProfileLabel: "Edit",
  }).replace(
    'sessions-client-card__edit"',
    'sessions-client-card__edit" data-sessions-team-profile-edit',
  );

  return `<div class="sessions-client-profile sessions-team-profile"><div class="sessions-client-profile__header">${renderProfileNav()}</div>${card}${renderTeamProfileMeta(member)}${renderTeamProfileSchedule(member)}</div>`;
}

function renderAddTeamMemberSurface() {
  const back = renderGhostButton({
    label: "Back",
    icon: "chevron-left",
    className: "sessions-client-profile__back",
  }).replace("<button ", '<button type="button" data-sessions-add-team-close ');
  const navClose = renderGhostButton({
    icon: "close",
    ariaLabel: "Close add team member",
    className: "sessions-client-profile__close",
  }).replace("<button ", '<button type="button" data-sessions-add-team-close ');
  const cancel = renderSessionsButton({
    variant: "secondary",
    label: "Cancel",
  }).replace("<button ", '<button type="button" data-sessions-add-team-close ');
  const save = renderSessionsButton({
    variant: "primary",
    label: "Save",
    type: "submit",
  }).replace("<button ", '<button form="sessions-add-team-form" ');
  const form = renderTeamMemberForm(
    { name: "", email: "", phone: "", role: "No Access" },
    {
      idPrefix: "add-team",
      formId: "sessions-add-team-form",
      formAttribute: "data-sessions-add-team-form",
    },
  ).replace('placeholder="e.g. James" name="email"', 'placeholder="jamese@gmail.com" name="email"');
  const photo = renderSessionsAvatarEdit({ size: "large", editLabel: "Add photo" });
  const actions = `<div class="sessions-add-client__actions">${cancel}${save}</div>`;
  const chevron = sessionsAsset("IconChevronDown.svg");
  const cue = `<div class="sessions-add-client__scroll-cue is-hidden" data-sessions-add-client-scroll-cue aria-hidden="true"><span class="sessions-add-client__scroll-cue-chevron" style="--sessions-add-client-scroll-chevron: url('${chevron}')"></span></div>`;
  return `<div class="sessions-notifications sessions-surface-step"><div class="sessions-add-client__nav">${back}${navClose}</div><div class="sessions-notifications__heading">${renderSessionsPageHeader({
    title: "Add new team member",
    body: "Add your new team member's information here",
  })}</div>${photo}${form}${actions}${cue}</div>`;
}

export function renderAddTeamMemberDrawer() {
  const close = renderSessionsButton({
    variant: "secondary",
    icon: "close",
    ariaLabel: "Close add team member",
    className: "sessions-surface-close",
  }).replace("<button ", '<button data-sessions-add-team-close ');

  return `<div class="sessions-surface-scrim" data-sessions-add-team-scrim hidden></div><div class="sessions-surface-drawer is-sessions-inner-page" data-sessions-add-team role="dialog" aria-label="Add new team member" hidden>${close}${renderSessionsSurface({ children: renderAddTeamMemberSurface() })}</div>`;
}

export function renderTeamMemberProfileDrawer() {
  const close = renderSessionsButton({
    variant: "secondary",
    icon: "close",
    ariaLabel: "Close team member profile",
    className: "sessions-surface-close",
  }).replace("<button ", '<button data-sessions-client-profile-close ');

  return `<div class="sessions-surface-scrim" data-sessions-client-profile-scrim hidden></div><div class="sessions-surface-drawer is-sessions-inner-page" data-sessions-client-profile role="dialog" aria-label="Team member profile" hidden>${close}${renderSessionsSurface({
    children: `<div data-sessions-client-profile-body></div>`,
  })}</div>`;
}

function closeTeamActionMenus(root) {
  root.querySelectorAll("[data-sessions-team-actions]").forEach((actions) => {
    const menu = actions.querySelector(".sessions-team-list__menu");
    const trigger = actions.querySelector(":scope > .sessions-button");
    actions.classList.remove("is-open");
    trigger?.setAttribute("aria-expanded", "false");
    if (!menu) return;
    menu.classList.remove("is-closing");
    menu.hidden = true;
  });
  document.body.classList.remove("is-team-sheet-open");
}

function setTeamProfileOpen(root, open) {
  const surface = root.querySelector("[data-sessions-client-profile]");
  const scrim = root.querySelector("[data-sessions-client-profile-scrim]");
  return setSessionsSurfaceDrawerOpen({ drawer: surface, scrim, open, hideScrimOnMobile: true });
}

function memberFromRow(row, members) {
  const name = row?.querySelector(".sessions-team-list__name")?.textContent?.trim();
  return members.find((member) => member.name === name);
}

function paintTeamRow(row, member) {
  const name = row.querySelector(".sessions-team-list__name");
  if (name) name.textContent = member.name;
  const email = row.querySelector(".sessions-team-list__email");
  if (email) email.textContent = member.email;
  const phone = row.querySelector(".sessions-team-list__phone");
  if (phone) phone.textContent = member.phone;
  const role = row.querySelector(".sessions-team-list__role");
  if (role) role.textContent = member.role;
  row.querySelectorAll(".sessions-avatar").forEach((avatar) => {
    const img = avatar.querySelector("img");
    if (img && member.avatarSrc) img.src = member.avatarSrc;
    avatar.setAttribute("aria-label", member.name);
  });
}

function setAddTeamOpen(root, open) {
  const surface = root.querySelector("[data-sessions-add-team]");
  const scrim = root.querySelector("[data-sessions-add-team-scrim]");
  return setSessionsSurfaceDrawerOpen({ drawer: surface, scrim, open, hideScrimOnMobile: true });
}

function resetAddTeamPhoto(root) {
  const avatar = root.querySelector("[data-sessions-add-team] .sessions-avatar");
  const input = root.querySelector("[data-sessions-add-team] .sessions-avatar-edit__input");
  if (input) input.value = "";
  if (!avatar) return;
  const image = avatar.querySelector(".sessions-avatar__image");
  if (image?.dataset.objectUrl) URL.revokeObjectURL(image.dataset.objectUrl);
  avatar.classList.remove("sessions-avatar--image");
  avatar.classList.add("sessions-avatar--initials");
  avatar.querySelector(".sessions-avatar__inner")?.replaceChildren();
}

function readPhotoFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

function loadPhoto(src) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("photo"));
    image.src = src;
  });
}

function jpegPhoto(image, size, quality) {
  const scale = Math.min(1, size / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", quality);
}

async function fitTeamPhoto(file) {
  const image = await loadPhoto(await readPhotoFile(file));
  let size = 320;
  let quality = 0.8;
  let result = "";
  for (let attempt = 0; attempt < 6; attempt += 1) {
    result = jpegPhoto(image, size, quality);
    if (result.length <= 180000) return result;
    size = Math.round(size * 0.75);
    quality = Math.max(0.5, quality - 0.1);
  }
  return result.length <= 180000 ? result : "";
}

function paintAddTeamInitial(root, value) {
  const avatar = root.querySelector("[data-sessions-add-team] .sessions-avatar");
  if (!avatar || avatar.classList.contains("sessions-avatar--image")) return;
  const letter = String(value || "").trim().charAt(0).toUpperCase();
  const inner = avatar.querySelector(".sessions-avatar__inner");
  if (!inner) return;
  avatar.classList.add("sessions-avatar--initials");
  if (!letter) {
    inner.replaceChildren();
    return;
  }
  let mark = inner.querySelector(".sessions-avatar__initial");
  if (!mark) {
    mark = document.createElement("span");
    mark.className = "sessions-avatar__initial";
    mark.setAttribute("aria-hidden", "true");
    inner.replaceChildren(mark);
  }
  mark.textContent = letter;
}

function showStoredPhoto(avatar, dataUrl) {
  let image = avatar.querySelector(".sessions-avatar__image");
  if (image?.dataset.objectUrl) {
    URL.revokeObjectURL(image.dataset.objectUrl);
    delete image.dataset.objectUrl;
  }
  if (!image) {
    avatar.classList.remove("sessions-avatar--initials");
    avatar.classList.add("sessions-avatar--image");
    image = document.createElement("img");
    image.className = "sessions-avatar__image";
    image.alt = "";
    avatar.querySelector(".sessions-avatar__inner")?.replaceChildren(image);
  }
  image.src = dataUrl;
}

export function setupTeamMemberProfiles(root, { members = [], onUpdated, onAdded } = {}) {
  if (root.dataset.teamMemberProfilesBound === "true") return;
  root.dataset.teamMemberProfilesBound = "true";
  setupSessionsAvatarEdits(root);

  let currentMember = null;
  let currentRow = null;
  let profileStepAnimating = false;
  let addTeamPhoto = Promise.resolve("");

  const mountProfileBody = (html) => {
    const body = root.querySelector("[data-sessions-client-profile-body]");
    if (!body) return;
    body.classList.remove("is-fading");
    body.innerHTML = `<div class="sessions-surface-steps"><div class="sessions-surface-step-panel is-step-active">${html}</div></div>`;
    setupSessionsAvatarEdits(root);
    tintProfileAvatars();
  };

  const tintProfileAvatars = () => {
    if (!currentMember) return;
    root.querySelectorAll("[data-sessions-client-profile] .sessions-avatar").forEach((avatar) => {
      tintMemberAvatar(avatar, currentMember.name);
    });
  };

  const swapProfileView = async (html, direction = "forward") => {
    const body = root.querySelector("[data-sessions-client-profile-body]");
    if (!body) return;

    const steps = body.querySelector(".sessions-surface-steps");
    const from = steps?.querySelector(".sessions-surface-step-panel.is-step-active");

    if (!steps || !from || prefersReducedSurfaceMotion() || profileStepAnimating) {
      mountProfileBody(html);
      return;
    }

    const to = document.createElement("div");
    to.className = "sessions-surface-step-panel";
    to.innerHTML = html;
    steps.appendChild(to);

    profileStepAnimating = true;
    await runSurfaceStepTransition(steps, from, to, direction);
    from.remove();
    profileStepAnimating = false;
    setupSessionsAvatarEdits(root);
    tintProfileAvatars();
  };

  const showProfile = () => {
    if (!currentMember) return;
    swapProfileView(renderTeamMemberProfile(currentMember), "back");
  };

  const openMember = (member, row, { edit = false } = {}) => {
    if (!member) return;
    closeTeamActionMenus(root);
    currentMember = member;
    currentRow = row;
    mountProfileBody(edit ? renderTeamMemberEdit(member) : renderTeamMemberProfile(member));
    setTeamProfileOpen(root, true);
  };

  root.addEventListener("click", (event) => {
    if (event.target.closest("[data-sessions-add-team-open]")) {
      event.preventDefault();
      setTeamProfileOpen(root, false);
      currentMember = null;
      currentRow = null;
      root.querySelector("[data-sessions-add-team-form]")?.reset();
      resetAddTeamPhoto(root);
      addTeamPhoto = Promise.resolve("");
      setAddTeamOpen(root, true).then(() => requestAnimationFrame(() => syncSessionsAddClientScrollCues(root)));
      return;
    }

    const addDrawer = root.querySelector("[data-sessions-add-team]");
    if (addDrawer && !addDrawer.hidden && event.target.closest("[data-sessions-add-team-close], [data-sessions-add-team-scrim]")) {
      event.preventDefault();
      setAddTeamOpen(root, false);
      return;
    }

    if (event.target.closest("[data-sessions-team-profile-edit]")) {
      event.preventDefault();
      if (currentMember) swapProfileView(renderTeamMemberEdit(currentMember), "forward");
      return;
    }

    if (event.target.closest("[data-sessions-team-profile-shifts]")) {
      event.preventDefault();
      const name = currentMember?.name || "";
      setTeamProfileOpen(root, false);
      currentMember = null;
      currentRow = null;
      switchToTeamShifts(root, name);
      return;
    }

    if (event.target.closest("[data-sessions-edit-team-cancel]")) {
      event.preventDefault();
      showProfile();
      return;
    }

    if (event.target.closest("[data-sessions-client-profile-close], [data-sessions-client-profile-scrim]")) {
      setTeamProfileOpen(root, false);
      currentMember = null;
      currentRow = null;
      return;
    }

    if (event.target.closest(".sessions-team-sheet__close, .sessions-team-list__menu .sessions-team-sheet__scrim")) {
      closeTeamActionMenus(root);
      return;
    }

    const action = event.target.closest("[data-sessions-team-action]");
    if (action) {
      event.preventDefault();
      const row = action.closest(".sessions-team-list__row");
      const member = memberFromRow(row, members);
      if (!member) return;
      currentMember = member;
      currentRow = row;
      closeTeamActionMenus(root);
      const body = root.querySelector("[data-sessions-client-profile-body]");
      if (action.dataset.sessionsTeamAction === "edit" && body) {
        const drawerOpen = root.querySelector("[data-sessions-client-profile]:not([hidden])");
        if (drawerOpen && currentMember) {
          swapProfileView(renderTeamMemberEdit(currentMember), "forward");
        } else {
          openMember(member, row, { edit: true });
        }
      }
      return;
    }

    const row = event.target.closest(".sessions-team-list__row:not(.sessions-team-list__head)");
    if (row && !event.target.closest("[data-sessions-team-actions]")) {
      const member = memberFromRow(row, members);
      if (member) openMember(member, row);
    }
  }, true);

  root.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    const addDrawer = root.querySelector("[data-sessions-add-team]");
    if (addDrawer && !addDrawer.hidden) {
      setAddTeamOpen(root, false);
      return;
    }
    if (root.querySelector("[data-sessions-team-actions].is-open")) {
      closeTeamActionMenus(root);
      return;
    }
    if (root.querySelector("[data-sessions-edit-team]")) {
      showProfile();
      return;
    }
    setTeamProfileOpen(root, false);
    currentMember = null;
    currentRow = null;
  });

  root.addEventListener("submit", (event) => {
    const form = event.target.closest("[data-sessions-edit-team-form]");
    if (!form || !currentMember) return;
    event.preventDefault();
    const data = new FormData(form);
    const firstName = String(data.get("firstName") || "").trim();
    const lastName = String(data.get("lastName") || "").trim();
    const name = [firstName, lastName].filter(Boolean).join(" ");
    const countryCode = String(data.get("countryCode") || "").trim();
    const phoneDigits = String(data.get("phone") || "").trim();
    currentMember.name = name || currentMember.name;
    currentMember.email = String(data.get("email") || "").trim();
    currentMember.phone = phoneDigits ? `${countryCode} ${phoneDigits}` : currentMember.phone;
    currentMember.role = String(data.get("role") || "").trim() || currentMember.role;

    if (currentRow) paintTeamRow(currentRow, currentMember);
    onUpdated?.(currentMember);
    showProfile();
  });

  root.addEventListener("input", (event) => {
    if (event.target?.id !== "add-team-first-name") return;
    paintAddTeamInitial(root, event.target.value);
  });

  root.addEventListener("change", (event) => {
    const input = event.target.closest?.("[data-sessions-add-team] .sessions-avatar-edit__input");
    const file = input?.files?.[0];
    const avatar = input?.closest("[data-sessions-avatar-edit]")?.querySelector(".sessions-avatar");
    if (!file || !avatar || !file.type.startsWith("image/")) return;
    addTeamPhoto = fitTeamPhoto(file).then((dataUrl) => {
      if (dataUrl) showStoredPhoto(avatar, dataUrl);
      return dataUrl;
    }).catch(() => "");
  });

  root.addEventListener("submit", async (event) => {
    const form = event.target.closest("[data-sessions-add-team-form]");
    if (!form) return;
    event.preventDefault();
    const data = new FormData(form);
    const name = [data.get("firstName"), data.get("lastName")].map((value) => String(value || "").trim()).filter(Boolean).join(" ");
    if (!name) return;
    const countryCode = String(data.get("countryCode") || "").trim();
    const phoneDigits = String(data.get("phone") || "").trim();
    const created = await appendTeamMember({
      name,
      email: String(data.get("email") || "").trim(),
      phone: phoneDigits ? `${countryCode} ${phoneDigits}` : "",
      role: String(data.get("role") || "").trim(),
      avatarSrc: await addTeamPhoto,
    });
    if (!created) return;
    form.reset();
    setAddTeamOpen(root, false);
    onAdded?.(created);
  });
}
