'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useState, type CSSProperties, type ReactNode } from 'react';
import { ArrowUpRight, ChevronLeft, ChevronRight, Moon, Sun } from 'lucide-react';
import { getAboutPath } from '@/features/about/lib/paths';
import { getArticlesPath } from '@/features/articles/lib/paths';
import { CONTACT_EMAIL } from '../lib/contact';
import { ColumnMenuPanel, ColumnMenuToggle, type ColumnMenuItem } from './ColumnMenu';
import portfolioStyles from './portfolio.module.css';
import styles from './site-card.module.css';

export type SiteCardCopy = {
    homeLabel: string;
    themeToggle: string;
    detailsLabel: string;
    contactAction: string;
    menuOpen: string;
    menuClose: string;
    menuLabel: string;
    menuHome: string;
    menuWork: string;
    menuArticles: string;
    menuAbout: string;
    menuContact: string;
    menuMe: string;
};

function toggleTheme() {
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

/**
 * The card every inner page shares with the home: a floating panel with the
 * menu button and the wordmark in its toolbar, the page's own details in its
 * body, and the profile and contact on a small card just below it. The menu
 * morphs the card itself, as on the home.
 */
export function SiteCard({ locale, copy, children }: { locale: string; copy: SiteCardCopy; children: ReactNode }) {
    const [menuOpen, setMenuOpen] = useState(false);
    const localeRoot = `/${locale}`;
    const aboutPath = getAboutPath(locale === 'en' ? 'en' : 'es');
    const menuItems: ColumnMenuItem[] = [
        { href: `${localeRoot}#top`, label: copy.menuHome },
        { href: `${localeRoot}#work`, label: copy.menuWork },
        { href: getArticlesPath(locale), label: copy.menuArticles },
        { href: `${localeRoot}#about`, label: copy.menuAbout },
        { href: aboutPath, label: copy.menuMe },
        { href: `${localeRoot}#contact`, label: copy.menuContact },
    ];
    const open = menuOpen ? 'true' : undefined;

    return (
        <>
            <button
                className={`${portfolioStyles.themeToggle} ${styles.themeToggle}`}
                type="button"
                onClick={toggleTheme}
                aria-label={copy.themeToggle}
            >
                <Sun className={portfolioStyles.themeIconLight} aria-hidden="true" />
                <Moon className={portfolioStyles.themeIconDark} aria-hidden="true" />
            </button>

            <aside
                className={styles.card}
                aria-label={copy.detailsLabel}
                data-menu-open={open}
                style={{ '--menu-items': menuItems.length } as CSSProperties}
            >
                <header className={styles.header}>
                    <ColumnMenuToggle
                        open={menuOpen}
                        openLabel={copy.menuOpen}
                        closeLabel={copy.menuClose}
                        onToggle={() => setMenuOpen(current => !current)}
                    />
                    <Link href={localeRoot} className={styles.brand} aria-label={copy.homeLabel}>
                        <Image src="/logotipo.svg" alt="" width={519} height={92} priority />
                    </Link>
                </header>

                <div className={styles.top}>
                    <ColumnMenuPanel
                        open={menuOpen}
                        label={copy.menuLabel}
                        items={menuItems}
                        onNavigate={() => setMenuOpen(false)}
                    />
                    <div className={styles.body}>{children}</div>
                </div>
            </aside>

            <div
                className={styles.footer}
                data-menu-open={open}
                style={{ '--menu-items': menuItems.length } as CSSProperties}
            >
                <Link className={portfolioStyles.socialLink} href={aboutPath}>
                    Bas Bravo
                </Link>
                <a className={portfolioStyles.contactAction} href={`mailto:${CONTACT_EMAIL}`}>
                    <span>{copy.contactAction}</span>
                    <ArrowUpRight aria-hidden="true" />
                </a>
            </div>
        </>
    );
}

/* Building blocks for what the card (and its mobile twin at the end of the page) holds. */

export type CardFact = { label?: string; value: ReactNode };

/** Facts as an inset grouped block of label and value rows. */
export function CardFacts({ facts, label }: { facts: CardFact[]; label?: string }) {
    return (
        <dl className={styles.group} aria-label={label}>
            {facts.map((fact, index) => (
                <div className={styles.fact} key={index}>
                    {fact.label ? <dt>{fact.label}</dt> : null}
                    <dd>{fact.value}</dd>
                </div>
            ))}
        </dl>
    );
}

export type CardLink = { href: string; title: string; meta?: string; external?: boolean };

/** A titled inset grouped list of links, each row ending in a chevron or, when it leaves the site, an outward arrow. */
export function CardLinks({ label, links, empty, nav = false }: { label?: string; links: CardLink[]; empty?: string; nav?: boolean }) {
    const Wrapper = nav ? 'nav' : 'section';
    return (
        <Wrapper className={styles.section} aria-label={nav ? label : undefined}>
            {label ? <p className={styles.sectionLabel}>{label}</p> : null}
            {links.length > 0 ? (
                <ul className={styles.group}>
                    {links.map(link => {
                        const content = (
                            <>
                                <span className={styles.linkTitle}>{link.title}</span>
                                {link.meta ? <span className={styles.linkMeta}>{link.meta}</span> : null}
                                {link.external
                                    ? <ArrowUpRight className={styles.linkIcon} aria-hidden="true" />
                                    : <ChevronRight className={styles.linkIcon} aria-hidden="true" />}
                            </>
                        );
                        return (
                            <li key={link.href}>
                                {link.external ? (
                                    <a className={styles.link} href={link.href} target="_blank" rel="noreferrer me">{content}</a>
                                ) : (
                                    <Link className={styles.link} href={link.href}>{content}</Link>
                                )}
                            </li>
                        );
                    })}
                </ul>
            ) : empty ? <p className={styles.empty}>{empty}</p> : null}
        </Wrapper>
    );
}

/** Ways back, as tinted capsules with a leading chevron. */
export function CardBackLinks({ links }: { links: Array<{ href: string; label: string }> }) {
    return (
        <div className={styles.actions}>
            {links.map(link => (
                <Link key={link.href} className={`${portfolioStyles.aboutMeLink} ${styles.back}`} href={link.href}>
                    <ChevronLeft aria-hidden="true" />
                    <span>{link.label}</span>
                </Link>
            ))}
        </div>
    );
}

/** Vertical rhythm for the card's sections. */
export function CardStack({ children }: { children: ReactNode }) {
    return <div className={styles.stack}>{children}</div>;
}
