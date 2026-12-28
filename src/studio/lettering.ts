// A small, reusable monochrome texture. Resize the *drawing*, not the texture,
// so the GPU allocation survives edits and client navigation.
export function createLettering() {
  const canvas = document.createElement('canvas');
  canvas.width = 3072;
  canvas.height = 768;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('No 2D context for the lettering.');

  const draw = (word: string) => {
    const text = word.toUpperCase();
    ctx.resetTransform();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!text) return 1;
    ctx.font = '500 480px "Bodoni Moda", Georgia, serif';
    ctx.letterSpacing = '6px';
    const m = ctx.measureText(text);
    const width = m.actualBoundingBoxLeft + m.actualBoundingBoxRight + 40;
    const height = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent + 16;
    ctx.scale(canvas.width / width, canvas.height / height);
    ctx.fillStyle = '#fff';
    ctx.fillText(text, m.actualBoundingBoxLeft + 20, m.actualBoundingBoxAscent + 8);
    return width / height * 0.95;
  };

  return { canvas, draw };
}
