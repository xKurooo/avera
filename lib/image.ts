// Kompres foto pakaian di sisi browser sebelum disimpan sebagai teks (data URL) ke database.
// Sisi terpanjang maksimal 600 px, kualitas JPEG 0.6, dan panjang teks maksimal 150.000 karakter
// agar sesuai aturan kolom `photo` di supabase/schema.sql.

const PHOTO_MAX_SIDE = 600;
const PHOTO_QUALITY = 0.6;
const MAX_PHOTO_LENGTH = 150_000;

export async function compressPhoto(file: File): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("NOT_IMAGE");

  const url = URL.createObjectURL(file);
  try {
    const img = await loadImage(url);
    const scale = Math.min(1, PHOTO_MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
    const width = Math.max(1, Math.round(img.naturalWidth * scale));
    const height = Math.max(1, Math.round(img.naturalHeight * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("NO_CANVAS");

    // JPEG tidak mendukung transparan; latar putih mencegah bagian transparan menjadi hitam.
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    let dataUrl = canvas.toDataURL("image/jpeg", PHOTO_QUALITY);
    // Jika foto sangat rumit hingga melampaui batas 150.000 karakter, turunkan kualitas sedikit lagi.
    if (dataUrl.length > MAX_PHOTO_LENGTH) {
      dataUrl = canvas.toDataURL("image/jpeg", 0.42);
    }
    if (dataUrl.length > MAX_PHOTO_LENGTH) {
      throw new Error("PHOTO_TOO_LARGE");
    }
    return dataUrl;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("LOAD_FAILED"));
    img.src = src;
  });
}

