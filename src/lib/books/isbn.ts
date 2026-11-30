/** ISBNs as books print them: on the barcode (EAN-13, 978/979) or, on older ones, as ten digits. */

/** EAN-13 weights the digits 1, 3, 1, 3…: a whole code adds up to a multiple of ten. */
const eanSum = (code: string) => [...code].reduce((total, digit, index) => total + Number(digit) * (index % 2 ? 3 : 1), 0)

/** A valid ISBN in `text`, as thirteen bare digits; null for anything else (other barcodes, typos, titles). */
export function isbnFrom(text: string | null | undefined): string | null {
  const code = (text ?? '').replace(/[\s-]/g, '').toUpperCase()
  if (/^97[89]\d{10}$/.test(code)) return eanSum(code) % 10 === 0 ? code : null
  if (!/^\d{9}[\dX]$/.test(code)) return null
  // ISBN-10 weights 10 down to 1, X standing for ten; it becomes 978 + its first nine + a new check digit.
  const sum10 = [...code].reduce((total, digit, index) => total + (digit === 'X' ? 10 : Number(digit)) * (10 - index), 0)
  if (sum10 % 11 !== 0) return null
  const body = `978${code.slice(0, 9)}`
  return `${body}${(10 - (eanSum(body) % 10)) % 10}`
}
