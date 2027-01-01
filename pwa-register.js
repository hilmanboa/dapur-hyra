(()=>{
  if (!('serviceWorker' in navigator)) return;
  const script = document.currentScript;
  if (!script || !script.src) return;
  const workerUrl = new URL('service-worker.js', script.src);
  const scopeUrl = new URL('./', script.src);
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(workerUrl, { scope: scopeUrl.pathname })
      .catch(err => console.warn('PWA service worker gagal didaftarkan:', err));
  }, { once: true });
})();
