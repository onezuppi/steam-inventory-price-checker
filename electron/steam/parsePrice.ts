/**
 * Decides what the last separator of a number means. With both kinds present it is the
 * decimal one. A lone kind is a thousands separator if it repeats or is followed by
 * exactly three digits (prices never have three decimals), unless the integer part is 0.
 */
const decimalIndex = (digits: string): number => {
  const last = Math.max(digits.lastIndexOf(","), digits.lastIndexOf("."));
  if (last < 0 || (digits.includes(",") && digits.includes("."))) {
    return last;
  }
  const repeated = digits.indexOf(digits[last]) !== last;
  const groupsThousands = digits.length - last - 1 === 3 && digits.slice(0, last) !== "0";
  return repeated || groupsThousands ? -1 : last;
};

/** Reads a Steam price label such as "$1,234" or "12,50 pуб.". Returns 0 if there is none. */
export const parsePrice = (label: unknown): number => {
  if (typeof label !== "string") {
    return 0;
  }
  // Currency text can leave stray separators at the ends, like the dot of "pуб.".
  const digits = label.replace(/[^\d.,]/g, "").replace(/^[.,]+|[.,]+$/g, "");
  const point = decimalIndex(digits);
  const integer = (point < 0 ? digits : digits.slice(0, point)).replace(/[.,]/g, "");
  const parsed = Number.parseFloat(point < 0 ? integer : `${integer}.${digits.slice(point + 1)}`);
  return Number.isFinite(parsed) ? parsed : 0;
};
