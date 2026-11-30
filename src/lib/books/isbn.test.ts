import { describe, expect, it } from 'vitest'
import { isbnFrom } from './isbn'

describe('isbnFrom', () => {
  it('takes a valid ISBN-13 as printed on the barcode or with hyphens and spaces', () => {
    expect(isbnFrom('9788437604572')).toBe('9788437604572')
    expect(isbnFrom('978-84-376-0457-2')).toBe('9788437604572')
    expect(isbnFrom(' 978 84 9066 319 6 ')).toBe('9788490663196')
    expect(isbnFrom('9791032305690')).toBe('9791032305690')
  })

  it('turns an ISBN-10 into its ISBN-13, also with a final X', () => {
    expect(isbnFrom('8437604575')).toBe('9788437604572')
    expect(isbnFrom('84-376-0457-5')).toBe('9788437604572')
    expect(isbnFrom('080442957x')).toBe('9780804429573')
  })

  it('refuses a wrong check digit', () => {
    expect(isbnFrom('9788437604573')).toBeNull()
    expect(isbnFrom('8437604576')).toBeNull()
  })

  it('refuses barcodes that are not books, and anything else', () => {
    // A valid EAN-13 from the supermarket: right check digit, but not 978/979.
    expect(isbnFrom('4006381333931')).toBeNull()
    expect(isbnFrom('Rayuela')).toBeNull()
    expect(isbnFrom('97884376045')).toBeNull()
    expect(isbnFrom('')).toBeNull()
    expect(isbnFrom(null)).toBeNull()
  })
})
