// Foto vor dem Senden verkleinern: längste Kante höchstens 1024 px, aufrecht, JPEG mit 80 % Qualität. Ort und Aufnahmedaten fallen dabei weg.

import { scaledSize } from "../domain/estimate";

/** Liefert das JPEG als Base64; wirft, wenn die Datei kein lesbares Bild ist. */
export async function preparePhoto(file: Blob): Promise<string> {
  const image = await createImageBitmap(file, { imageOrientation: "from-image" });
  try {
    const canvas = document.createElement("canvas");
    const { width, height } = scaledSize(image.width, image.height);
    Object.assign(canvas, { width, height });
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Bild nicht lesbar");
    // JPEG kennt keine Transparenz; ohne Grund würde sie schwarz.
    context.fillStyle = "#fff";
    context.fillRect(0, 0, width, height);
    context.imageSmoothingQuality = "high";
    context.drawImage(image, 0, 0, width, height);
    const url = canvas.toDataURL("image/jpeg", 0.8);
    if (!url.startsWith("data:image/jpeg;base64,")) throw new Error("Bild nicht lesbar");
    return url.slice(url.indexOf(",") + 1);
  } finally {
    image.close();
  }
}
