import { shiftOn } from "/src/pages/shiftStore.js";
import { toNavigatorDateValue } from "/ds/src/components/patterns/navigator.js";

// A partial day off replaces the day's shift in the roster. The calendar
// uses shop hours either side of that absence.
export function boundsForShift(block) {
  if (block?.kind === "shift" && block.start != null && block.end > block.start) {
    return { start: block.start, end: block.end };
  }
  if (block?.kind === "time-off" && block.start != null && block.end > block.start) {
    return { start: 540, end: 1080, offStart: block.start, offEnd: block.end };
  }
  return null;
}

export function shiftBounds(staffName, date, allowOutsideShift = false) {
  if (!staffName || !date || toNavigatorDateValue(date) !== date) return null;
  const block = shiftOn(staffName, date);
  const bounds = boundsForShift(block);
  // A one-off appointment can extend the working day, but never erase leave.
  if (allowOutsideShift !== true || !block || (block.kind === "time-off" && !bounds)) return bounds;
  return { ...bounds, start: 0, end: 24 * 60 };
}

export function fitsShift(bounds, start, duration) {
  const end = start + duration;
  return !!bounds && duration > 0 && start >= bounds.start && end <= bounds.end &&
    (bounds.offStart == null || end <= bounds.offStart || start >= bounds.offEnd);
}

// Use local calendar days, including a possible carry-over from yesterday.
function conflict(candidate, rows, ignoreId) {
  const start = Number(candidate.hour) * 60 + Number(candidate.minute);
  const end = start + Number(candidate.durationMinutes);
  return rows.find((row) => {
    if (!row || row.staffName !== candidate.staffName || (ignoreId && row.id === ignoreId)) return false;
    if (row.status?.toLowerCase() === "cancelled") return false;
    const offset = row.date === candidate.date ? 0 : (Date.parse(row.date) - Date.parse(candidate.date)) / 60000;
    const rowStart = offset + Number(row.hour) * 60 + Number(row.minute);
    return start < rowStart + Number(row.durationMinutes) && end > rowStart;
  }) || null;
}

export function findAppointmentConflict(candidate, rows = []) {
  return conflict(candidate, rows, candidate.ignoreId);
}

export function availabilityIssue(candidate, appointments = [], blocks = []) {
  const { staffName, date, hour, minute, durationMinutes, allowOutsideShift } = candidate;
  if (!Number.isInteger(hour) || !Number.isInteger(minute) || minute < 0 || minute >= 60 ||
      !Number.isInteger(durationMinutes) || !fitsShift(shiftBounds(staffName, date, allowOutsideShift), hour * 60 + minute, durationMinutes)) {
    return "Outside shift";
  }
  if (findAppointmentConflict(candidate, appointments)) return "Booked";
  if (conflict(candidate, blocks)) return "Blocked";
  return "";
}
