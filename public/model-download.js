// Every part is checked before an unchanged model file is offered to the browser.
export async function assembleModel(manifest, readPart, onProgress = () => {}) {
  if (manifest.schema !== 'orca-live-checked-download-1' || !manifest.parts?.length ||
      manifest.parts.reduce((n, p) => n + p.bytes, 0) !== manifest.bytes) throw Error('Invalid model download manifest');
  const parts = []; let completed = 0;
  for (const part of manifest.parts) {
    const data = await readPart(part);
    if (data.byteLength !== part.bytes) throw Error('Incomplete model part');
    const digest = await crypto.subtle.digest('SHA-256', data);
    const hex = Array.from(new Uint8Array(digest), n => n.toString(16).padStart(2, '0')).join('');
    if (hex !== part.sha256) throw Error('Model part checksum mismatch');
    parts.push(data); completed += data.byteLength; onProgress(completed / manifest.bytes);
  }
  return new Blob(parts, { type: manifest.fileName.endsWith('.glb') ? 'model/gltf-binary' : 'application/gzip' });
}

if (typeof document !== 'undefined') document.addEventListener('click', async event => {
  const link = event.target.closest?.('a[data-orca-download]');
  if (!link || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  if (link.getAttribute('aria-busy') === 'true') return;
  link.setAttribute('aria-busy', 'true');
  const status = document.createElement('span');
  status.setAttribute('role', 'status'); status.style.cssText = 'display:block;font-size:.85em;color:#b8ead2';
  link.after(status); status.textContent = 'Preparing complete model…';
  try {
    const manifestUrl = new URL(link.href);
    const response = await fetch(manifestUrl);
    if (!response.ok) throw Error('Download manifest unavailable');
    const manifest = await response.json();
    const blob = await assembleModel(manifest, async part => {
      const url = new URL(part.url, manifestUrl);
      if (url.origin !== location.origin && url.origin !== 'https://mx2d8chgmefm4bhz.public.blob.vercel-storage.com') throw Error('Unexpected model part origin');
      const result = await fetch(url);
      if (!result.ok) throw Error('Model part unavailable');
      return result.arrayBuffer();
    }, fraction => { status.textContent = `Preparing complete model · ${Math.round(fraction * 100)}%`; });
    const url = URL.createObjectURL(blob), download = document.createElement('a');
    download.href = url; download.download = manifest.fileName; download.click();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    status.textContent = 'Complete model checked. Download ready.';
  } catch (error) { status.textContent = `Download could not finish: ${error.message}. Select the link to retry.`; }
  finally { link.removeAttribute('aria-busy'); }
});
