'use client';

import Link from 'next/link';
import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { ArrowUpRight, Menu, Moon, Sun, X } from 'lucide-react';
import { CONTACT_EMAIL } from '../lib/contact';
import { toggleTheme } from '../lib/theme';
import styles from './portfolio.module.css';

export type ColumnMenuItem = {
    href: string;
    label: string;
};

type ColumnMenuToggleProps = {
    open: boolean;
    openLabel: string;
    closeLabel: string;
    onToggle: () => void;
};

type ColumnMenuPanelProps = {
    open: boolean;
    label: string;
    items: ColumnMenuItem[];
    onNavigate: () => void;
    /** Shown under the links on a phone, where the menu fills the screen. */
    footer?: ReactNode;
};

export function ColumnMenuToggle({ open, openLabel, closeLabel, onToggle }: ColumnMenuToggleProps) {
    return (
        <button
            className={styles.menuToggle}
            type="button"
            aria-expanded={open}
            aria-controls="column-menu"
            aria-label={open ? closeLabel : openLabel}
            onClick={onToggle}
        >
            {open ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
        </button>
    );
}

export function ColumnMenuPanel({ open, label, items, onNavigate, footer }: ColumnMenuPanelProps) {
    const onNavigateRef = useRef(onNavigate);
    const menuRef = useRef<HTMLElement>(null);

    useEffect(() => {
        onNavigateRef.current = onNavigate;
    }, [onNavigate]);

    useEffect(() => {
        if (!open) return;

        let closeTimer = 0;

        function scheduleClose() {
            if (closeTimer) return;
            closeTimer = window.setTimeout(() => {
                onNavigateRef.current();
            }, 200);
        }

        function handleKeyDown(event: KeyboardEvent) {
            if (event.key === 'Escape') onNavigateRef.current();
        }

        // A press anywhere outside the dropdown closes it; the buttons that toggle it handle themselves.
        function handlePointerDown(event: PointerEvent) {
            const target = event.target;
            if (!(target instanceof Element)) return;
            if (menuRef.current?.contains(target)) return;
            if (target.closest('[aria-controls="column-menu"]')) return;
            onNavigateRef.current();
        }

        window.addEventListener('scroll', scheduleClose, { passive: true });
        window.addEventListener('wheel', scheduleClose, { passive: true });
        window.addEventListener('keydown', handleKeyDown);
        window.addEventListener('pointerdown', handlePointerDown);
        return () => {
            window.removeEventListener('pointerdown', handlePointerDown);
            window.clearTimeout(closeTimer);
            window.removeEventListener('scroll', scheduleClose);
            window.removeEventListener('wheel', scheduleClose);
            window.removeEventListener('keydown', handleKeyDown);
        };
    }, [open]);

    return (
        <nav
            ref={menuRef}
            id="column-menu"
            className={styles.columnMenu}
            data-open={open ? 'true' : undefined}
            aria-hidden={!open}
            aria-label={label}
            {...(!open ? { inert: true } : {})}
        >
            <ul className={styles.columnMenuList}>
                {items.map((item, index) => (
                    <li
                        className={styles.columnMenuItem}
                        key={item.href}
                        style={{ '--item-index': index } as CSSProperties}
                    >
                        {item.href.startsWith('#') ? (
                            <a
                                className={styles.columnMenuLink}
                                href={item.href}
                                onClick={(event) => {
                                    if (item.href === '#top') {
                                        event.preventDefault();
                                        const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
                                        window.history.replaceState(null, '', '#top');
                                        window.scrollTo({
                                            top: 0,
                                            left: 0,
                                            behavior: reducedMotion ? 'auto' : 'smooth',
                                        });
                                    }
                                    onNavigate();
                                }}
                            >
                                {item.label}
                            </a>
                        ) : (
                            // Another page: navigated within the app, so the field can decode into it.
                            <Link className={styles.columnMenuLink} href={item.href} onClick={onNavigate}>
                                {item.label}
                            </Link>
                        )}
                    </li>
                ))}
            </ul>
            {footer ? <div className={styles.columnMenuFooter}>{footer}</div> : null}
        </nav>
    );
}

/**
 * The foot of the menu on a phone: the way to get in touch and the colour
 * mode, which on a phone have no bar of their own.
 */
export function ColumnMenuFooter({ contactAction, themeToggle }: { contactAction: string; themeToggle: string }) {
    return (
        <>
            <a className={styles.farewellContact} href={`mailto:${CONTACT_EMAIL}`}>
                <span>{contactAction}</span>
                <ArrowUpRight aria-hidden="true" />
            </a>
            <button className={styles.menuThemeToggle} type="button" onClick={toggleTheme} aria-label={themeToggle}>
                <Sun className={styles.themeIconLight} aria-hidden="true" />
                <Moon className={styles.themeIconDark} aria-hidden="true" />
            </button>
        </>
    );
}
