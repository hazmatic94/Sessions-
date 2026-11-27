import { renderSessionsButton } from "../button/button.js";
import { escapeHtml } from "../../utils.js";

const AVATAR_SIZE_CLASSES = {
  small: "sessions-avatar--sm",
  sm: "sessions-avatar--sm",
  medium: "sessions-avatar--md",
  md: "sessions-avatar--md",
  large: "sessions-avatar--lg",
  lg: "sessions-avatar--lg",
};

function resolveAvatarSizeClass(size = "medium") {
  return AVATAR_SIZE_CLASSES[size] ?? AVATAR_SIZE_CLASSES.medium;
}

function resolveAvatarSrcSet(src, srcSet) {
  if (srcSet !== undefined) return srcSet;
  if (!src) return "";

  const [path, query = ""] = String(src).split("?");
  const suffix = query ? `?${query}` : "";
  if (path.startsWith("/assets/demo/")) return "";

  const at2x = path.replace(/(\.[^./]+)$/, "@2x$1");

  if (at2x === path) return "";

  return `${at2x}${suffix} 2x`;
}

export function renderSessionsAvatar({
  src,
  srcSet,
  alt = "",
  name,
  initial,
  label,
  href,
  size = "medium",
  className = "",
} = {}) {
  const classes = [
    "sessions-avatar",
    resolveAvatarSizeClass(size),
    src ? "sessions-avatar--image" : "sessions-avatar--initials",
    className,
  ]
    .filter(Boolean)
    .join(" ");
  const resolvedInitial = resolveInitial({ initial, name });
  const resolvedSrcSet = resolveAvatarSrcSet(src, srcSet);
  const contentMarkup = src
    ? `<img class="sessions-avatar__image" src="${escapeHtml(src)}"${resolvedSrcSet ? ` srcset="${escapeHtml(resolvedSrcSet)}"` : ""} alt="${escapeHtml(alt)}" decoding="async" />`
    : resolvedInitial
      ? `<span class="sessions-avatar__initial" aria-hidden="true">${escapeHtml(resolvedInitial)}</span>`
      : "";
  const inner = `<span class="sessions-avatar__inner">${contentMarkup}</span>`;
  const resolvedLabel = label ?? alt ?? name ?? (resolvedInitial ? `User ${resolvedInitial}` : "Profile");

  if (href) {
    return `<a class="${classes}" href="${escapeHtml(href)}" aria-label="${escapeHtml(resolvedLabel)}">${inner}</a>`;
  }

  if (label) {
    return `<button class="${classes}" type="button" aria-label="${escapeHtml(label)}">${inner}</button>`;
  }

  const ariaLabel = resolvedLabel ? ` aria-label="${escapeHtml(resolvedLabel)}"` : "";
  const role = src || resolvedInitial ? ' role="img"' : "";

  return `<span class="${classes}"${role}${ariaLabel}>${inner}</span>`;
}

export function renderSessionsAvatarEdit({
  editLabel = "Edit photo",
  ...avatar
} = {}) {
  const button = renderSessionsButton({
    variant: "secondary",
    icon: "edit",
    ariaLabel: editLabel,
    className: "sessions-avatar-edit__button",
  });

  return `<div class="sessions-avatar-edit" data-sessions-avatar-edit>${renderSessionsAvatar(avatar)}${button}<input class="sessions-avatar-edit__input" type="file" accept="image/*" tabindex="-1" aria-hidden="true"></div>`;
}

function showAvatarPhoto(avatar, url) {
  let image = avatar.querySelector(".sessions-avatar__image");
  if (!image) {
    avatar.classList.remove("sessions-avatar--initials");
    avatar.classList.add("sessions-avatar--image");
    image = document.createElement("img");
    image.className = "sessions-avatar__image";
    image.alt = "";
    avatar.querySelector(".sessions-avatar__inner")?.replaceChildren(image);
  }
  image.removeAttribute("srcset");
  if (image.dataset.objectUrl) URL.revokeObjectURL(image.dataset.objectUrl);
  image.src = url;
  image.dataset.objectUrl = url;
}

function avatarEditRoot(root) {
  return root === document ? document.documentElement : root;
}

export function setupSessionsAvatarEdits(root = document) {
  const binding = avatarEditRoot(root);
  if (binding.dataset.sessionsAvatarEditsBound === "true") return;
  binding.dataset.sessionsAvatarEditsBound = "true";

  root.addEventListener("click", (event) => {
    const button = event.target.closest("[data-sessions-avatar-edit] .sessions-avatar-edit__button");
    if (!button) return;
    event.preventDefault();
    button.parentElement?.querySelector(".sessions-avatar-edit__input")?.click();
  });

  root.addEventListener("change", (event) => {
    const input = event.target.closest?.(".sessions-avatar-edit__input");
    const file = input?.files?.[0];
    if (!file || !file.type.startsWith("image/")) return;
    const avatar = input.closest("[data-sessions-avatar-edit]")?.querySelector(".sessions-avatar");
    if (!avatar) return;
    showAvatarPhoto(avatar, URL.createObjectURL(file));
  });
}

function resolveInitial({ initial, name } = {}) {
  const value = initial ?? name;
  if (!value) return "";
  return String(value).trim().charAt(0).toUpperCase();
}
