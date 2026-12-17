import styles from './portfolio.module.css';

/**
 * Phone only: the frosted band behind the toolbar. Stacked layers blur the page
 * beneath more and more toward the top, each fading out lower down, so the blur
 * eases off gradually instead of ending on a hard edge.
 */
export function HeaderBlur() {
    return (
        <div className={styles.headerBlur} aria-hidden="true">
            <span />
            <span />
            <span />
            <span />
            <span />
            <span />
        </div>
    );
}
