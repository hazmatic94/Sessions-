import { bindAuthEntry, renderAuthEntry } from "/src/pages/authEntry.js?v=codestep5";

export function mountLoginPage(root) {
  root.innerHTML = renderAuthEntry();
  bindAuthEntry(root);
}
