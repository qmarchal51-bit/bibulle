/**
 * Convertit un canvas en image. Chrome peut retarder toBlob indéfiniment quand la page
 * est inactive : passé un court délai, on encode de façon synchrone.
 */
export function toImage(c: HTMLCanvasElement, type: string, quality: number): Promise<Blob> {
  return new Promise((ok, no) => {
    const timer = setTimeout(() => {
      try {
        const [head, data] = c.toDataURL(type, quality).split(',');
        if (!data) throw new Error();
        ok(new Blob([Uint8Array.from(atob(data), (x) => x.charCodeAt(0))], { type: head.slice(5, head.indexOf(';')) }));
      } catch { no(new Error('Mémoire insuffisante pour afficher cette page.')); }
    }, 150);
    c.toBlob((b) => { if (b) { clearTimeout(timer); ok(b); } }, type, quality);
  });
}
