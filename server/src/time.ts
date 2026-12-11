const formatters = new Map<string, Intl.DateTimeFormat>();

function wallClockAsUtc(ms: number, zone: string): number {
  let f = formatters.get(zone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-CA', {
      timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit',
      day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
    });
    formatters.set(zone, f);
  }
  const p: Record<string, number> = {};
  for (const x of f.formatToParts(ms)) p[x.type] = Number(x.value);
  return Date.UTC(p.year!, p.month! - 1, p.day!, p.hour!, p.minute!, p.second!);
}

/** Yerel saat -> UTC ISO. Yaz saati geçişleri Intl üzerinden çözülür. */
export function localToUtc(date: string, time: string, zone: string): string {
  const [h, m] = time.split(':');
  const wall = Date.parse(`${date}T${h!.padStart(2, '0')}:${m}:00Z`);
  let utc = wall;
  for (let i = 0; i < 2; i++) utc = wall - (wallClockAsUtc(utc, zone) - utc);
  return new Date(utc).toISOString();
}

export const istanbulDate = (iso: string) =>
  new Date(Date.parse(iso) + 3 * 3600_000).toISOString().slice(0, 10);

export const DAY = 86_400_000;
