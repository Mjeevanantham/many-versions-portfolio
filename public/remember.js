/* global localStorage, document, location */
// Sends a returning visitor straight to the version they picked last time.
// Runs before the page is drawn, so the chooser never flashes. "#choose" always shows it.
(() => {
  try {
    const saved = localStorage.getItem('viewer');
    const path = saved && document.currentScript.dataset[saved];
    if (path && location.hash !== '#choose') location.replace(path);
  } catch {
    // Storage is blocked: show the chooser.
  }
})();
