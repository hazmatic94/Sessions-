const HEADER_ALIASES = {
  name: ["name", "client name", "full name", "customer name", "customer"],
  firstName: ["first name", "first", "given name", "firstname"],
  lastName: ["last name", "last", "surname", "family name", "lastname"],
  email: ["email", "email address", "e mail", "e-mail"],
  phone: ["phone", "mobile", "mobile number", "phone number", "cell", "cellphone", "telephone"],
};

export function parseClientsCsv(text) {
  const rows = parseCsv(String(text || "").replace(/^\uFEFF/, ""));
  if (!rows.length) return [];

  const headerMap = mapHeaders(rows[0]);
  const dataRows = headerMap ? rows.slice(1) : rows;
  const clients = [];

  for (const row of dataRows) {
    const client = headerMap ? clientFromMappedRow(row, headerMap) : clientFromPlainRow(row);
    if (client?.name) clients.push(client);
  }

  return clients;
}

export function clientImportKey(client) {
  const email = String(client?.email || "").trim().toLowerCase();
  if (email) return `email:${email}`;
  const phone = String(client?.phone || "").replace(/\D/g, "");
  if (phone) return `phone:${phone}`;
  return `name:${String(client?.name || "").trim().toLowerCase()}`;
}

function mapHeaders(row) {
  const mapped = {};
  row.forEach((cell, index) => {
    const header = normalizeHeader(cell);
    for (const [field, aliases] of Object.entries(HEADER_ALIASES)) {
      if (aliases.includes(header) && mapped[field] == null) mapped[field] = index;
    }
  });
  return mapped.name != null || mapped.firstName != null || mapped.lastName != null ? mapped : null;
}

function clientFromMappedRow(row, headerMap) {
  const first = cell(row, headerMap.firstName);
  const last = cell(row, headerMap.lastName);
  const name = cell(row, headerMap.name) || [first, last].filter(Boolean).join(" ");
  return {
    name: name.trim(),
    email: cell(row, headerMap.email),
    phone: cell(row, headerMap.phone),
  };
}

function clientFromPlainRow(row) {
  return {
    name: String(row[0] || "").trim(),
    email: String(row[1] || "").trim(),
    phone: String(row[2] || "").trim(),
  };
}

function cell(row, index) {
  return index == null ? "" : String(row[index] || "").trim();
}

function normalizeHeader(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ");
}

function parseCsv(text) {
  const rows = [];
  let row = [];
  let cellValue = "";
  let quoted = false;

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    const next = text[i + 1];

    if (quoted) {
      if (char === '"' && next === '"') {
        cellValue += '"';
        i += 1;
      } else if (char === '"') {
        quoted = false;
      } else {
        cellValue += char;
      }
      continue;
    }

    if (char === '"') {
      quoted = true;
      continue;
    }
    if (char === ",") {
      row.push(cellValue);
      cellValue = "";
      continue;
    }
    if (char === "\n" || char === "\r") {
      if (char === "\r" && next === "\n") i += 1;
      row.push(cellValue);
      if (row.some((value) => String(value).trim())) rows.push(row);
      row = [];
      cellValue = "";
      continue;
    }
    cellValue += char;
  }

  row.push(cellValue);
  if (row.some((value) => String(value).trim())) rows.push(row);
  return rows;
}
