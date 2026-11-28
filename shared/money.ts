export const roundCents = (value: number): number => Number(value.toFixed(2));

export const sum = (values: number[]): number => values.reduce((total, value) => total + value, 0);
