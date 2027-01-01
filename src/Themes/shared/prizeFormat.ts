// Prize money formatting shared by the tournament form (dashboard/PrizePoolFields)
// and the prize pool overlays. South-Asian currencies group the Indian way
// (12,00,000); everything else the western way (1,200,000).
const INDIAN = new Set(['RS', 'INR', '₹', 'NPR', 'PKR', 'LKR', 'BDT', 'RS.']);

export const isIndianGrouping = (currency?: string) => INDIAN.has(String(currency || '').trim().toUpperCase());

export function formatPrize(n: number, currency?: string): string {
  const v = Number(n) || 0;
  return v.toLocaleString(isIndianGrouping(currency) ? 'en-IN' : 'en-US', { maximumFractionDigits: 2 });
}

export const ordinal = (n: number) => {
  const s = ['TH', 'ST', 'ND', 'RD'];
  const v = n % 100;
  return `${n}${s[(v - 20) % 10] || s[v] || s[0]}`;
};
