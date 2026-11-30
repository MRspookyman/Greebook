import { BarcodeDetector, prepareZXingModule, purgeZXingModule } from 'barcode-detector/ponyfill'
import wasm from 'zxing-wasm/reader/zxing_reader.wasm?url'

/**
 * The reader for browsers without their own (Safari on iPhone): ZXing compiled to wasm.
 * Only ever loaded with `import()`, and its wasm comes from this site, not from the library's default CDN.
 */

const overrides = { locateFile: (path: string, prefix: string) => (path.endsWith('.wasm') ? wasm : prefix + path) }

/** Ready to read, so a failed download shows now and not mid-scan. */
export async function zxingReader(): Promise<BarcodeDetector> {
  try {
    await prepareZXingModule({ overrides, fireImmediately: true })
  } catch (error) {
    // The library keeps a failed load: forget it, so the next try downloads again.
    purgeZXingModule()
    throw error
  }
  return new BarcodeDetector({ formats: ['ean_13'] })
}
