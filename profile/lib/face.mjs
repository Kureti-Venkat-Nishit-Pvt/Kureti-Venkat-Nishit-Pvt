// Read the photo, crop to the face and reduce it to a grid of shade levels.
import sharp from 'sharp';

/**
 * Returns { size, cells } where cells[row*size+col] is:
 *   0      -> plain background (drawn as an empty square)
 *   1..7   -> darkness, 1 = lightest tone of the subject, 7 = darkest
 *
 * crop: { left, top, size } as fractions of the image width.
 * background: luminance (0..1) at or above which a pixel counts as background.
 */
export async function faceGrid(file, { crop, grid = 40, background = 0.9, shades = 7, gamma = 1 }) {
  const meta = await sharp(file).metadata();
  const W = meta.width;
  const H = meta.height;
  const side = Math.round(Math.min(crop.size * W, W, H));
  const left = Math.max(0, Math.min(W - side, Math.round(crop.left * W)));
  const top = Math.max(0, Math.min(H - side, Math.round(crop.top * W)));

  const raw = await sharp(file)
    .rotate()
    .flatten({ background: '#ffffff' })
    .extract({ left, top, width: side, height: side })
    .greyscale()
    .resize(grid, grid, { kernel: 'cubic' })
    .raw()
    .toBuffer();

  const lum = [...raw].map((v) => v / 255);
  const subject = lum.filter((v) => v < background).sort((a, b) => a - b);
  // stretch the subject's tones between its 3rd and 97th percentile
  const lo = subject.length ? subject[Math.floor(subject.length * 0.03)] : 0;
  const hi = subject.length ? subject[Math.floor(subject.length * 0.97)] : background;
  const span = Math.max(0.05, hi - lo);

  const cells = lum.map((v) => {
    if (v >= background) return 0;
    const light = Math.min(1, Math.max(0, (v - lo) / span)) ** gamma; // 0 dark .. 1 light
    return Math.min(shades, Math.max(1, shades - Math.floor(light * shades)));
  });
  return { size: grid, cells };
}
