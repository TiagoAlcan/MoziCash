/**
 * Prepara a foto da nota para envio: reduz para no máximo 2000 px no lado maior
 * e recomprime em JPEG. Uma foto de celular (4–12 MB) vira ~300–900 KB, o que
 * acelera o envio e cabe no limite da hospedagem, sem perder a legibilidade.
 */
const MAX_SIDE = 2000;
const QUALITY = 0.85;
const MAX_ORIGINAL_BYTES = 3.3 * 1024 * 1024; // ~4,4 MB em base64: abaixo do limite da Vercel

export interface PreparedImage {
  base64: string; // sem o prefixo "data:"
  mimeType: string;
  previewUrl: string;
}

const readAsBase64 = (blob: Blob): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',', 2)[1] ?? '');
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });

export async function prepareReceiptImage(file: File): Promise<PreparedImage> {
  if (!file.type.startsWith('image/') && !/\.(heic|heif)$/i.test(file.name)) {
    throw new Error('Escolha um arquivo de imagem (foto da nota).');
  }
  try {
    // createImageBitmap já aplica a orientação EXIF (foto tirada com o celular "em pé").
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('canvas');
    ctx.fillStyle = '#ffffff'; // PNG com transparência vira fundo branco, não preto
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', QUALITY));
    if (!blob) throw new Error('toBlob');
    return { base64: await readAsBase64(blob), mimeType: 'image/jpeg', previewUrl: URL.createObjectURL(blob) };
  } catch {
    // Navegador que não decodifica o formato (ex.: HEIC fora do Safari): envia o original, se couber.
    if (file.size > MAX_ORIGINAL_BYTES) {
      throw new Error('Não consegui abrir esta foto. Tente uma foto em JPG ou PNG, ou tire uma nova.');
    }
    const mimeType = file.type || (/\.heif$/i.test(file.name) ? 'image/heif' : 'image/heic');
    return { base64: await readAsBase64(file), mimeType, previewUrl: URL.createObjectURL(file) };
  }
}
