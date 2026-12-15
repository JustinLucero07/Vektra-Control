/** Aritmética de dinero en centavos (enteros) para evitar errores de coma flotante. */
export const toCents = (v: string | number | null | undefined) => Math.round(Number(v ?? 0) * 100);
export const fromCents = (c: number) => (c / 100).toFixed(2);
export const sumMoney = (...v: (string | number | null | undefined)[]) => fromCents(v.reduce<number>((a, x) => a + toCents(x), 0));
