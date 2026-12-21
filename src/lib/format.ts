
const DAYS = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];
const SHORT = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'];
const MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];

// Türkiye sabit UTC+3 kullanır; cihazın saat dilimi ne olursa olsun İstanbul saati gösterilir.
const tr = (iso: string | number) => new Date(new Date(iso).getTime() + 3 * 3600_000);
const two = (n: number) => String(n).padStart(2, '0');

export const dayKey = (iso: string | number) => tr(iso).toISOString().slice(0, 10);
export const time = (iso: string) => { const d = tr(iso); return `${two(d.getUTCHours())}:${two(d.getUTCMinutes())}`; };
export const dateTime = (iso: string | null) => (iso ? `${shortDate(dayKey(iso))} ${time(iso)}` : 'bilinmiyor');
export const shortDate = (day: string) => day.split('-').reverse().join('.');

/** Maç saatinin listede ve maç sayfasında nasıl yazılacağı: kısa ve uzun hâli. */
export function kickoffText(r: { kickoff: string; timeConfirmed: boolean; timing?: 'tahmini' | 'hafta' }): { short: string; long: string } {
  if (r.timing === 'hafta') { const d = new Date(`${dayKey(r.kickoff)}T00:00:00Z`); return { short: 'Gün belli değil', long: `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} civarındaki hafta sonu; gün ve saat belli değil` }; }
  if (r.timing === 'tahmini') return { short: `~${time(r.kickoff)}`, long: `${dayTitle(dayKey(r.kickoff))}, ${time(r.kickoff)} (saat kesinleşmedi)` };
  return r.timeConfirmed ? { short: time(r.kickoff), long: `${dayTitle(dayKey(r.kickoff))}, ${time(r.kickoff)}` } : { short: 'Saat yok', long: `${dayTitle(dayKey(r.kickoff))}, saat belli değil` };
}

const relative = (day: string) => {
  const now = Date.now();
  return day === dayKey(now) ? 'Bugün' : day === dayKey(now + 86_400_000) ? 'Yarın' : null;
};
export function dayTitle(day: string): string {
  const d = new Date(`${day}T00:00:00Z`);
  const r = relative(day);
  return `${r ? `${r}, ` : ''}${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${DAYS[d.getUTCDay()]}`;
}
export function dayChip(day: string): string {
  const d = new Date(`${day}T00:00:00Z`);
  return relative(day) ?? `${SHORT[d.getUTCDay()]} ${d.getUTCDate()}`;
}
export const pct = (x: number) => `%${Math.round(x * 100)}`;
export const odds = (x: number | null | undefined) => (x == null ? '–' : x.toFixed(2));
export const num = (x: number, d = 1) => x.toFixed(d).replace('.', ',');

/** Türkçe karakter ve büyük/küçük harf duyarsız arama anahtarı. */
export const fold = (s: string) =>
  s.replace(/[ıİ]/g, 'i').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
