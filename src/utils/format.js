export function formatAud(value) {
  const number = typeof value === "number"
    ? value
    : Number(String(value ?? "").replace(/[^0-9.-]/g, ""));
  const amount = Number.isFinite(number) ? number : 0;
  const formatted = new Intl.NumberFormat("en-AU", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
  return `A$ ${formatted}`;
}

export function formatPhone(value) {
  const raw = String(value || "").trim();
  if (!raw) return "";
  let digits = raw.replace(/\D/g, "");
  if (digits.startsWith("61") && digits.length > 9) digits = digits.slice(2);
  if (digits.startsWith("0")) digits = digits.slice(1);
  if (digits.length !== 9) return raw;
  return `+61 ${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6)}`;
}

export function formatDuration(value) {
  return String(value || "")
    .replace(/(\d+)\s*hr\b/g, "$1 hr")
    .replace(/(\d+)\s*min\b/g, "$1 min")
    .replace(/(\d+)h\b/g, "$1 hr");
}

function selfCheck() {
  if (formatAud(3100) !== "A$ 3,100.00") throw new Error("formatAud");
  if (formatAud("A$ 5040") !== "A$ 5,040.00") throw new Error("formatAud string");
  if (formatPhone("+61 461455500") !== "+61 461 455 500") throw new Error("formatPhone");
  if (formatPhone("+61 0461455500") !== "+61 461 455 500") throw new Error("formatPhone trunk");
  if (formatDuration("45min") !== "45 min") throw new Error("formatDuration min");
  if (formatDuration("9hr") !== "9 hr") throw new Error("formatDuration hr");
  if (formatDuration("90h") !== "90 hr") throw new Error("formatDuration compact");
}

selfCheck();
