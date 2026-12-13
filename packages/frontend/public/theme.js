/* global window, document */
// Reserve the passkey action before the first layout, even on a slow module load.
if (window.isSecureContext && 'PublicKeyCredential' in window) document.documentElement.dataset.passkeys = '';
// Apply the saved color scheme before the first paint.
try {
  const theme = window.localStorage.getItem('theme');
  if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme;
}
catch {
  // Native controls still work when storage is disabled.
}
