'use client';

import { PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useSyncExternalStore } from 'react';
import styles from './portfolio.module.css';

/*
 * Whether the card is tucked away to the left. It lives on <html>, which
 * outlasts client navigation, so the next page's card opens in the same state
 * without animating; a reload brings the card back out.
 */
const COLLAPSED = 'data-card-collapsed';

function subscribe(onChange: () => void) {
    const observer = new MutationObserver(onChange);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: [COLLAPSED] });
    return () => observer.disconnect();
}

const isCollapsed = () => document.documentElement.hasAttribute(COLLAPSED);

/** Slides the card (and its footer) off to the left, leaving only this button in view to bring it back. */
export function CardCollapseToggle({ className, inert }: { className?: string; inert?: boolean }) {
    const t = useTranslations('Portfolio.menu');
    const collapsed = useSyncExternalStore(subscribe, isCollapsed, () => false);
    const Icon = collapsed ? PanelLeftOpen : PanelLeftClose;

    return (
        <button
            className={`${styles.menuToggle} ${styles.collapseToggle} ${className ?? ''}`}
            type="button"
            aria-label={collapsed ? t('expand') : t('collapse')}
            aria-expanded={!collapsed}
            tabIndex={inert ? -1 : undefined}
            onClick={() => document.documentElement.toggleAttribute(COLLAPSED, !collapsed)}
        >
            <Icon key={collapsed ? 'open' : 'close'} className={styles.collapseIcon} aria-hidden="true" />
        </button>
    );
}
