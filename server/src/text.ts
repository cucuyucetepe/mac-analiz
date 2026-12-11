/** Aksan, büyük/küçük harf ve noktalama farklarını gideren anahtar. */
export function normalizeName(s: string): string {
  return s
    .replace(/[ıİ]/g, 'i')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}
export const slug = (s: string) => normalizeName(s).replace(/ /g, '-');
