import { isValidBarcode } from './barcode.js';

// Reads barcodes from a playing <video>. Calls onCode once with a valid product barcode.
// Returns a function that stops it.
export function watchForBarcode(video, onCode) {
  let stopped = false;
  const stop = () => { stopped = true; };
  const hit = code => {
    if (stopped || !isValidBarcode(code)) return false;
    stopped = true;
    onCode(code);
    return true;
  };
  (async () => {
    const formats = ['ean_13', 'ean_8', 'upc_a', 'itf'];
    const supported = 'BarcodeDetector' in window
      ? await window.BarcodeDetector.getSupportedFormats().catch(() => []) : [];
    if (supported.includes('ean_13')) await native(formats.filter(f => supported.includes(f)));
    else await zxing();
  })();
  return stop;

  // Built into Chrome on Android: fast, and reads at any angle.
  async function native(formats) {
    const detector = new window.BarcodeDetector({ formats });
    while (!stopped) {
      try { if ((await detector.detect(video)).some(r => hit(r.rawValue))) return; } catch { /* frame not ready */ }
      await new Promise(r => setTimeout(r, 80));
    }
  }

  // iPhones and older browsers. ZXing only reads straight-on codes, so each frame is tried at a
  // different angle. Upside down is covered by TRY_HARDER.
  async function zxing() {
    const [{ BrowserMultiFormatReader }, { DecodeHintType, BarcodeFormat }] = await Promise.all([
      import('@zxing/browser'), import('@zxing/library'),
    ]);
    const reader = new BrowserMultiFormatReader(new Map([
      [DecodeHintType.TRY_HARDER, true],
      [DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A, BarcodeFormat.ITF]],
    ]));
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const angles = [0, 90, 45, 135];
    for (let n = 0; !stopped; n++) {
      if (video.videoWidth) {
        // About 960px wide is plenty for a barcode and much quicker to read.
        const s = Math.min(1, 960 / video.videoWidth);
        const w = Math.round(video.videoWidth * s), h = Math.round(video.videoHeight * s);
        const rad = angles[n % angles.length] * Math.PI / 180;
        const cos = Math.abs(Math.cos(rad)), sin = Math.abs(Math.sin(rad));
        canvas.width = Math.round(w * cos + h * sin); canvas.height = Math.round(w * sin + h * cos);
        ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.translate(canvas.width / 2, canvas.height / 2);
        ctx.rotate(rad);
        ctx.drawImage(video, -w / 2, -h / 2, w, h);
        try { if (hit(reader.decodeFromCanvas(canvas).getText())) return; } catch { /* nothing at this angle */ }
      }
      await new Promise(r => setTimeout(r, 60));
    }
  }
}
