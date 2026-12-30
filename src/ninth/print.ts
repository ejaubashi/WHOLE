import { cells, printArt, type OpticalCard } from '@/core/optical';
export function preview(canvas: HTMLCanvasElement, record: OpticalCard, axis: number, slot: number) {
  const d = window.devicePixelRatio || 1;
  const size = Math.max(2, Math.round((canvas.clientWidth * d) / cells)) * cells;
  if (canvas.width !== size || canvas.height !== size) {
    canvas.width = size;
    canvas.height = size;
  }
  const ctx = canvas.getContext('2d')!;
  const u = size / cells;
  ctx.fillStyle = '#f8f6f1';
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = '#1f2047';
  for (let i = 0; i < cells * cells; i++) {
    if (record.bits[8 * i + axis * 4 + slot]) ctx.fillRect((i % cells) * u, Math.floor(i / cells) * u, u, u);
  }
  ctx.fillStyle = '#f8f6f160';
  for (let i = 0; i < cells; i++) {
    ctx.fillRect(i * u, 0, u * 0.14, size);
    ctx.fillRect(0, i * u, size, u * 0.11);
  }
}
export function raw(canvas: HTMLCanvasElement, record: OpticalCard) {
  const size = cells * 12;
  if (canvas.width !== size || canvas.height !== size) {
    canvas.width = size;
    canvas.height = size;
  }
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fffcf6';
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = '#101125';
  for (let i = 0; i < cells * cells; i++) {
    const x = (i % cells) * 12,
      y = Math.floor(i / cells) * 12;
    for (let n = 0; n < 8; n++)
      if (record.bits[i * 8 + n]) ctx.fillRect(x + (n % 4) * 3, y + Math.floor(n / 4) * 6, 3, 6);
  }
}
export function printView(panel: HTMLElement, data: OpticalCard) {
  panel.innerHTML = [0, 1]
    .map(
      m =>
        '<section><header><b>WHOLE &nbsp; / &nbsp; THE NINTH</b><span>0' +
        (m + 1) +
        ' &nbsp; ' +
        (m ? 'MASK' : 'ARTWORK') +
        '</span></header><h1>' +
        (m ? 'The viewing mask' : 'Two films on one sheet') +
        '</h1><p>' +
        (m
          ? 'Print on compatible clear film at actual size, with opaque black ink. Cut around the black square. Lay it over the first page with the top edges aligned. A bright window or light box makes it easier to see.'
          : 'Print this page on white paper at actual size. The square should measure 180 mm across. Use the same settings for the mask on clear film. The design has four stills per film.') +
        '</p><div class="tile">' +
        printArt(data, !!m) +
        '</div><p>' +
        (m
          ? 'Start with the white tick above the first black tick. Move right in 0.6 mm steps to play one film. Return to the start, then move the mask down 1.2 mm and slide it to the right again for the second film.'
          : 'The upper row of each cell holds a sequence through time. The lower row holds sections across the same cast. Keep the two sheets flat against each other as you move the mask.') +
        '</p><footer>WHOLE &nbsp; · &nbsp; Optical study &nbsp; / &nbsp; A4 &nbsp; / &nbsp; 100% &nbsp; / &nbsp; No scaling</footer></section>',
    )
    .join('');
}
