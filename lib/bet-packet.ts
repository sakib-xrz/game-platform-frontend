// Only the public table channel uses packed rows. Old servers and mixed
// versions still send the original event array or individual events.
export function unpackPublicBets<T>(packet: unknown): T[] {
  if (Array.isArray(packet)) return packet;
  if (!packet || typeof packet !== "object") return [];
  const { common, fields, rows } = packet as Record<string, unknown>;
  if (!common || typeof common !== "object" || !Array.isArray(rows)
    || !Array.isArray(fields) || fields.some(key => typeof key !== "string" || key === "__proto__")) return [];
  const events: T[] = [];
  for (const row of rows) {
    if (!Array.isArray(row) || row.length !== fields.length) return [];
    const event: Record<string, unknown> = { ...common };
    for (let i = 0; i < fields.length; i++) event[fields[i]] = row[i];
    events.push(event as T);
  }
  return events;
}
