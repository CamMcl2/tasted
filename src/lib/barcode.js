// EAN-8, UPC-A (12), EAN-13 and ITF-14 all end in the same kind of check digit. Checking it stops a
// misread or a QR code being looked up as a product.
export function isValidBarcode(code) {
  if (!/^(\d{8}|\d{12,14})$/.test(code || '')) return false;
  const digits = [...code].map(Number);
  const check = digits.pop();
  const sum = digits.reverse().reduce((s, d, i) => s + d * (i % 2 ? 1 : 3), 0);
  return (10 - (sum % 10)) % 10 === check;
}
