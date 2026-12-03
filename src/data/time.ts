export const dayMs = 86_400_000;

const dates = new Map<string,Intl.DateTimeFormat>();
const clocks = new Map<string,Intl.DateTimeFormat>();
export function localDate(iso: string | number, zone: string) {
  let format=dates.get(zone);
  if(!format){format=new Intl.DateTimeFormat("sv",{timeZone:zone,year:"numeric",month:"2-digit",day:"2-digit"});dates.set(zone,format);}
  return format.format(new Date(iso));
}
export function localInput(iso: string | number, zone: string) {
  let format=clocks.get(zone);
  if(!format){format=new Intl.DateTimeFormat("en-GB",{timeZone:zone,hour:"2-digit",minute:"2-digit",hourCycle:"h23"});clocks.set(zone,format);}
  return localDate(iso, zone) + "T" + format.format(new Date(iso));
}
export function toUtc(value: string, zone: string) {
  if (!value) return undefined;
  const normalized = value.length === 10 ? value + "T23:59" : value;
  const requested = Date.parse(normalized + "Z");
  if (!Number.isFinite(requested)) throw Error("Enter a valid date and time.");
  const observed = Date.parse(localInput(requested, zone) + "Z");
  return new Date(requested + requested - observed).toISOString();
}
export function formatDate(value: string | undefined, zone: string, time = false) {
  if (!value) return "—";
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: zone, day: "numeric", month: "short",
    ...(time ? { hour: "numeric", minute: "2-digit", hour12: true } : {}),
  }).format(new Date(value));
}
export const isOpen = (status: string) => status !== "Done" && status !== "Cancelled";
export const overdue = (dueAt?: string) => Boolean(dueAt && Date.parse(dueAt) < Date.now());
export function dateGroup(dueAt: string | undefined, zone: string) {
  if (!dueAt) return "No date";
  if (overdue(dueAt)) return "Overdue";
  const day = localDate(dueAt, zone);
  if (day === localDate(Date.now(), zone)) return "Today";
  if (day === localDate(Date.now() + dayMs, zone)) return "Tomorrow";
  return Date.parse(dueAt) < Date.now() + dayMs * 7 ? "This week" : "Later";
}
export function parseDue(value: string, zone: string) {
  const input = value.trim().toLowerCase();
  const relative = input.match(/^(today|tomorrow|in (\d+) days?|next (mon|tue|wed|thu|fri|sat|sun)(?:day)?)\s*(?:(\d{1,2})(?::(\d{2}))?\s*(am|pm)?)?$/);
  if (!relative) return toUtc(input.replace("t","T"), zone);
  const weekdays = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
  const today = localDate(Date.now(), zone);
  const currentDay = new Date(today + "T00:00Z").getUTCDay();
  const offset = relative[3] ? ((weekdays.indexOf(relative[3]) - currentDay + 7) % 7 || 7) : Number(relative[2] ?? (relative[1] === "tomorrow" ? 1 : 0));
  const date = new Date(Date.parse(today + "T00:00Z") + offset * dayMs).toISOString().slice(0,10);
  let hour = Number(relative[4] ?? 10);
  if (relative[6]) hour = hour % 12 + (relative[6] === "pm" ? 12 : 0);
  return toUtc(date + "T" + String(hour).padStart(2,"0") + ":" + (relative[5] ?? "00"),zone);
}
