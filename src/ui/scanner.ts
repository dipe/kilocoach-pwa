// Zugriff auf Kamera und den Barcode-Leser des Browsers (`BarcodeDetector`: Chrome auf Android, nicht in Firefox und Safari).

interface Detector { detect(source: HTMLVideoElement): Promise<{ rawValue: string }[]> }
interface DetectorClass { new (options: { formats: string[] }): Detector; getSupportedFormats(): Promise<string[]> }

/** Übliche Codes auf Lebensmitteln. */
const FORMATS = ["ean_13", "ean_8", "upc_a", "upc_e"];
const INTERVAL_MS = 150;
/** So viele Lesefehler nacheinander gelten als „nicht verfügbar“. */
const MAX_FAILURES = 10;

const detectorClass = () => (globalThis as { BarcodeDetector?: DetectorClass }).BarcodeDetector;

async function supportedFormats(): Promise<string[]> {
  try {
    const supported = (await detectorClass()?.getSupportedFormats()) ?? [];
    return FORMATS.filter((f) => supported.includes(f));
  } catch {
    return [];
  }
}
/** Ob dieser Browser Barcodes über die Kamera lesen kann. */
export const canScan = async (): Promise<boolean> => !!navigator.mediaDevices?.getUserMedia && (await supportedFormats()).includes("ean_13");

export type ScanError = "DENIED" | "CAMERA";

/** Zeigt die Kamera in `video` und meldet den ersten Code, der zweimal nacheinander gelesen wurde. Die Rückgabe beendet den Scan und die Kamera. */
export function startScan(video: HTMLVideoElement, onCode: (code: string) => void, onError: (error: ScanError) => void): () => void {
  let stopped = false;
  let stream: MediaStream | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const stop = () => {
    stopped = true;
    clearTimeout(timer);
    stream?.getTracks().forEach((t) => t.stop());
    video.srcObject = null;
  };
  const fail = (error: ScanError) => {
    if (stopped) return;
    stop();
    onError(error);
  };

  void (async () => {
    try {
      const detector = new (detectorClass()!)({ formats: await supportedFormats() });
      const opened = await navigator.mediaDevices.getUserMedia({
        audio: false, video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } },
      });
      stream = opened;
      // Während der Frage nach der Kamera geschlossen: gleich wieder ausschalten.
      if (stopped) return stop();
      opened.getVideoTracks()[0]?.addEventListener("ended", () => fail("CAMERA"));
      video.srcObject = opened;
      await video.play();
      let last: string | null = null;
      let failures = 0;
      const tick = async () => {
        try {
          const code = video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA ? (await detector.detect(video))[0]?.rawValue : undefined;
          if (stopped) return;
          failures = 0;
          if (code && code === last) {
            stop();
            return onCode(code);
          }
          last = code ?? last;
        } catch {
          if (++failures >= MAX_FAILURES) return fail("CAMERA");
        }
        if (!stopped) timer = setTimeout(() => void tick(), INTERVAL_MS);
      };
      void tick();
    } catch (e) {
      fail(e instanceof DOMException && e.name === "NotAllowedError" ? "DENIED" : "CAMERA");
    }
  })();
  return stop;
}
