/** Flips the colour mode and remembers it for the next visit. */
export function toggleTheme() {
    const currentTheme = document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
    const nextTheme = currentTheme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = nextTheme;
    document.documentElement.style.colorScheme = nextTheme;
    try {
        window.localStorage.setItem('basezero-theme', nextTheme);
    } catch {
        // The preference still applies to the current page.
    }
}
