export const roundCents = (value: number): number => Number(value.toFixed(2));

export const sum = (values: number[]): number => values.reduce((total, value) => total + value, 0);

/** Growth from zero to something is reported as 100%. */
export const percentChange = (previous: number, current: number): number => {
  if (previous > 0) {
    return roundCents(((current - previous) / previous) * 100);
  }
  return current > 0 ? 100 : 0;
};
