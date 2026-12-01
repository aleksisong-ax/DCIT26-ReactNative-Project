(() => {
  if (!("serviceWorker" in navigator)) return;

  const manifestLink = document.querySelector('link[rel="manifest"]');
  if (!manifestLink || !manifestLink.href) return;

  const appBase = new URL(".", manifestLink.href);
  const workerUrl = new URL("service-worker.js", appBase);

  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register(workerUrl.pathname, { scope: appBase.pathname })
      .catch((error) => {
        console.warn("StudyPrep offline support could not be enabled.", error);
      });
  });
})();
