// Applies the saved light or dark choice before the first paint, so the logo loader matches the
// app. The app stores the choice in usePalette (ui.tsx). External file: the CSP forbids inline scripts.
try {
  if (localStorage.getItem('spark-theme') === 'dark') {
    document.documentElement.classList.add('spark-dark');
    document.addEventListener('DOMContentLoaded', function () {
      var meta = document.querySelector('meta[name="theme-color"]');
      if (meta) meta.setAttribute('content', '#151311');
    });
  }
} catch (error) {
  // Storage can be unavailable (private mode or blocked); the light loader is a safe default.
}
