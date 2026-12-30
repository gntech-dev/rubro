// Allocate cumulative shares, so splitting a return never changes the final total.
export function returnShare(
  line: { quantity: string; lineTotal: string; lineTax: string; discountAmount?: string },
  quantity: number,
  returned = 0,
) {
  if (!/^\d+$/.test(line.quantity) || !Number.isSafeInteger(quantity) || quantity <= 0 ||
      !Number.isSafeInteger(returned) || returned < 0) throw new RangeError('Invalid quantity');
  const sold = BigInt(line.quantity);
  const before = BigInt(returned);
  const after = before + BigInt(quantity);
  if (after > sold) throw new RangeError('Quantity exceeds sale');
  function share(amount: string) {
    if (!/^\d+\.\d{2}$/.test(amount)) throw new RangeError('Invalid receipt amount');
    const cents = BigInt(amount.replace('.', ''));
    const allocated = (units: bigint) => (cents * units + sold / 2n) / sold;
    return allocated(after) - allocated(before);
  }
  const format = (value: bigint) => String(value / 100n) + '.' + String(value % 100n).padStart(2, '0');
  const net = share(line.lineTotal);
  const tax = share(line.lineTax);
  return {
    subtotal: format(net), taxTotal: format(tax), grandTotal: format(net + tax),
    discount: format(share(line.discountAmount ?? '0.00')),
  };
}
