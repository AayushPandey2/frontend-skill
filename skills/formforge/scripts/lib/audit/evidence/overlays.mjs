/**
 * Overlay descriptor generator (adapted from Impeccable Apache-2.0 overlay concept).
 */
export function buildDiagnosticOverlayScript(boxes = []) {
  const payload = JSON.stringify(boxes);
  return `(() => {
    document.querySelectorAll('[data-ff-overlay]').forEach(n => n.remove());
    for (const b of ${payload}) {
      const div = document.createElement('div');
      div.setAttribute('data-ff-overlay', b.label || 'flag');
      Object.assign(div.style, {
        position: 'fixed', left: b.x + 'px', top: b.y + 'px',
        width: b.width + 'px', height: b.height + 'px',
        outline: '2px solid #d97706', pointerEvents: 'none', zIndex: 999999
      });
      document.body.appendChild(div);
    }
  })();`;
}
