/** Formatea centavos ARS sin convertir la parte decimal a coma flotante. */
export function formatArsMinor(minor: number): string {
  if (!Number.isSafeInteger(minor) || minor < 0) return 'ARS —';
  const centsValue = BigInt(minor);
  const whole = centsValue / 100n;
  const cents = String(centsValue % 100n).padStart(2, '0');
  const formattedWhole = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 0 }).format(Number(whole));
  return `ARS ${formattedWhole},${cents}`;
}

/** Texto de entrada equivalente en pesos, compatible con parsePriceToMinor. */
export function formatArsInput(minor: number): string {
  if (!Number.isSafeInteger(minor) || minor < 0) return '';
  const centsValue = BigInt(minor);
  return `${centsValue / 100n}.${String(centsValue % 100n).padStart(2, '0')}`;
}
