export type Theme = 'light' | 'dark';
const preferenceKey = 'infracanvas-theme';
const system = matchMedia('(prefers-color-scheme: dark)');
function preference(): Theme | null {
  try {
    const value = localStorage.getItem(preferenceKey);
    return value === 'dark' || value === 'light' ? value : null;
  } catch {
    return null;
  }
}
export function currentTheme(): Theme {
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
}
function apply(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  document.documentElement.style.colorScheme = theme;
}
export function chooseTheme(theme: Theme) {
  try {
    localStorage.setItem(preferenceKey, theme);
  } catch {
    /* session only */
  }
  apply(theme);
}
system.addEventListener('change', () => {
  if (!preference()) apply(system.matches ? 'dark' : 'light');
});
