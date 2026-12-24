// Runs before the page is drawn, so a dark theme never flashes white first.
// No saved choice means: follow the computer's own setting.
(function () {
  var saved = null;
  try { saved = localStorage.getItem('hobbs-theme'); } catch (e) { /* storage blocked */ }
  var dark = saved ? saved === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
})();
