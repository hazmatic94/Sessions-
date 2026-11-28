export function capitalizeLeading(value) {
  const text = String(value ?? "");
  const match = /^(\s*)(\S)/.exec(text);
  if (!match) return text;
  const upper = match[2].toLocaleUpperCase();
  if (match[2] === upper) return text;
  const index = match[1].length;
  return text.slice(0, index) + upper + text.slice(index + 1);
}

export function capitalizeWords(value) {
  return String(value ?? "").replace(/(^|\s)(\S)/g, (space, gap, letter) => gap + letter.toLocaleUpperCase());
}

const NAME_FIELDS = new Set(["serviceName", "firstName", "lastName"]);

export function setupNameCapitalization() {
  if (document.documentElement.dataset.sessionsNameCase === "true") return;
  document.documentElement.dataset.sessionsNameCase = "true";
  document.addEventListener("input", (event) => {
    const field = event.target;
    if (!(field instanceof HTMLInputElement) || !NAME_FIELDS.has(field.name)) return;
    const next = field.name === "serviceName" ? capitalizeLeading(field.value) : capitalizeWords(field.value);
    if (next === field.value) return;
    const start = field.selectionStart;
    const end = field.selectionEnd;
    field.value = next;
    if (start != null && end != null) field.setSelectionRange(start, end);
  });
}
