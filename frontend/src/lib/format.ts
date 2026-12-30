const currency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

export const formatPrice = (cents: number) => currency.format(cents / 100);

export const onlyDigits = (value: string) => value.replace(/\D/g, '');

export const formatCpf = (value: string) =>
  onlyDigits(value)
    .slice(0, 11)
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})\.(\d{3})(\d)/, '$1.$2.$3')
    .replace(/(\d{3})(\d{1,2})$/, (match, a, b, offset) => (offset >= 8 ? `${a}-${b}` : match));

export function formatPhone(value: string): string {
  const digits = onlyDigits(value).slice(0, 11);
  if (digits.length <= 2) return digits;
  const split = digits.length === 11 ? 7 : 6;
  const rest = digits.slice(split);
  return `(${digits.slice(0, 2)}) ${digits.slice(2, split)}${rest && `-${rest}`}`;
}
