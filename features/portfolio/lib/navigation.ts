/**
 * Remembers, for the length of the visit, which kind of page the visitor just
 * left: the card uses it to morph from the home's width, and the back button
 * to know whether there is a page of the site to go back to.
 */
const LAST_PAGE_KEY = 'basezero-last-page';

export type PageKind = 'home' | 'inner';

export function markLeaving(kind: PageKind) {
    try {
        window.sessionStorage.setItem(LAST_PAGE_KEY, kind);
    } catch {
        // Without storage the card simply appears at its own width.
    }
}

export function lastPage(): PageKind | null {
    try {
        const value = window.sessionStorage.getItem(LAST_PAGE_KEY);
        return value === 'home' || value === 'inner' ? value : null;
    } catch {
        return null;
    }
}
