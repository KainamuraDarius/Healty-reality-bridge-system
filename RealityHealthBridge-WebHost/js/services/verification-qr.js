// QR codes point to the public verifier with only an opaque, sync-stable row ID.
// Patient names, diagnoses and other form content are never embedded in the QR.
function verificationQrHtml(kind, id, synced){
  if(!id || !window.RHBQRCode) return '';
  const url = new URL('verify.html', location.href);
  url.searchParams.set('type', kind);
  url.searchParams.set('id', id);
  const qr = new RHBQRCode(-1, RHBQRErrorCorrectLevel.M);
  qr.addData(url.href);
  qr.make();
  const n = qr.getModuleCount(), quiet = 4, size = n + quiet * 2;
  let path = '';
  for(let y=0;y<n;y++) for(let x=0;x<n;x++) if(qr.isDark(y,x)) path += `M${x+quiet} ${y+quiet}h1v1h-1z`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges" aria-label="QR code to verify this document"><rect width="${size}" height="${size}" fill="#fff"/><path d="${path}" fill="#111"/></svg>`;
  const ref = id.slice(-8).toUpperCase();
  return `<div class="rc-verify"><span class="rc-qr">${svg}</span><span><strong>Scan to verify</strong><small>Ref: ${esc(ref)}</small><small>${synced ? 'Online verification' : 'Awaiting sync before verification'}</small></span></div>`;
}
