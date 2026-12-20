// F0-02 placeholder shell; replaced by the renderer prototype in F0-06.
const canvas = document.getElementById('view') as HTMLCanvasElement;
const ctx = canvas.getContext('2d');
if (ctx) {
  canvas.width = innerWidth;
  canvas.height = innerHeight;
  ctx.fillStyle = '#d8e2ef';
  ctx.font = '24px system-ui';
  ctx.fillText('GENESIS', 24, 48);
}
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  navigator.serviceWorker.register('./sw.js').catch((err: unknown) => console.warn('SW registration failed', err));
}
