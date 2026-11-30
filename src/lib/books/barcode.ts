/** What the scanner asks of a barcode reader: the browser's own `BarcodeDetector`, or ZXing when it has none. */
export interface BarcodeReader {
  detect(source: HTMLVideoElement): Promise<Array<{ rawValue: string }>>
}

interface NativeDetector {
  new (options: { formats: string[] }): BarcodeReader
  getSupportedFormats(): Promise<string[]>
}

// Not in TypeScript's DOM library yet: Chrome on Android has it, Safari on iPhone does not.
declare global {
  interface Window {
    BarcodeDetector?: NativeDetector
  }
}

/** The native reader when it knows book barcodes (EAN-13); otherwise the wasm one, fetched only now. */
export async function barcodeReader(): Promise<BarcodeReader> {
  const Native = window.BarcodeDetector
  try {
    if (Native && (await Native.getSupportedFormats()).includes('ean_13')) return new Native({ formats: ['ean_13'] })
  } catch {
    // A half-built native API (some desktop Chromes): ZXing below reads just as well.
  }
  // Lazy on purpose: ZXing and its ~1 MB of wasm stay out of the app until a phone without a reader needs them.
  const { zxingReader } = await import('./zxing')
  return zxingReader()
}
