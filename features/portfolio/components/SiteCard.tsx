'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from 'react';
import { ArrowLeft, ArrowUpRight, ChevronRight, Moon, Sun } from 'lucide-react';
import { getAboutPath } from '@/features/about/lib/paths';
import { getArticlesPath } from '@/features/articles/lib/paths';
import { CONTACT_EMAIL } from '../lib/contact';
import { AsciiField } from './AsciiField';
import { CardCollapseToggle } from './CardCollapse';
import { lastPage, markLeaving } from '../lib/navigation';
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
    menuBack: string;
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
/**
 * Arriving from the home, the card and its footer start at the home card's
 * width and morph to their own, narrower one.
 */
function useMorphFromHome(elements: Array<RefObject<HTMLElement | null>>) {
    useLayoutEffect(() => {
        const cameFrom = lastPage();
        const nodes = elements.map(ref => ref.current).filter((node): node is HTMLElement => node !== null);
        const animate =
            cameFrom === 'home' &&
            window.matchMedia('(min-width: 801px)').matches &&
            !window.matchMedia('(prefers-reduced-motion: reduce)').matches;

        // Only the first page after the home morphs; a reload of it does not.
        if (cameFrom === 'home') markLeaving('inner');

        if (animate) {
            for (const node of nodes) {
                node.style.transition = 'none';
                node.style.width = 'var(--home-panel-width)';
            }
            // Commit the starting width, then let the card's own width transition take over.
            void nodes[0]?.offsetWidth;
            for (const node of nodes) {
                node.style.transition = '';
                node.style.width = '';
            }
        }

        return () => markLeaving('inner');
        // The refs are stable for the life of the card.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
}

/** How far down the page the field has faded to its faintest, as a share of the window's height. */
const FIELD_FADE_SPAN = 0.6;
/** The field's opacity once the page is scrolled that far. */
const FIELD_FADE_FLOOR = 0.2;

/**
 * The ASCII field dims as the visitor reads down the page, so it sits behind
 * the text almost unseen; it is back to full strength at the top.
 */
function useFieldFade(ref: RefObject<HTMLElement | null>) {
    useLayoutEffect(() => {
        const node = ref.current;
        if (!node) return;
        let frame = 0;

        function update() {
            frame = 0;
            const through = Math.min(1, Math.max(0, window.scrollY / (window.innerHeight * FIELD_FADE_SPAN)));
            // Eased out, so it dims quickly at first and settles gently at the floor.
            const eased = 1 - (1 - through) ** 2;
            node!.style.opacity = String(1 - (1 - FIELD_FADE_FLOOR) * eased);
        }

        function schedule() {
            if (!frame) frame = window.requestAnimationFrame(update);
        }

        update();
        window.addEventListener('scroll', schedule, { passive: true });
        window.addEventListener('resize', schedule, { passive: true });
        return () => {
            if (frame) window.cancelAnimationFrame(frame);
            window.removeEventListener('scroll', schedule);
            window.removeEventListener('resize', schedule);
        };
    }, [ref]);
}

/** Back to the page the visitor came from on this site, or else up to the page's parent. */
function useBack(fallbackHref: string) {
    const router = useRouter();
    const hasHistory = useRef(false);

    useLayoutEffect(() => {
        hasHistory.current = lastPage() !== null || document.referrer.startsWith(window.location.origin);
    }, []);

    return () => {
        if (hasHistory.current) router.back();
        else router.push(fallbackHref);
    };
}

export function SiteCard({
    locale,
    copy,
    backHref,
    children,
}: {
    locale: string;
    copy: SiteCardCopy;
    /** Where the back button goes when the visitor did not arrive from another page of the site. */
    backHref: string;
    children: ReactNode;
}) {
    const [menuOpen, setMenuOpen] = useState(false);
    const cardRef = useRef<HTMLElement>(null);
    const footerRef = useRef<HTMLDivElement>(null);
    const fieldRef = useRef<HTMLDivElement>(null);
    useMorphFromHome([cardRef, footerRef]);
    useFieldFade(fieldRef);
    const goBack = useBack(backHref);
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
            <div ref={fieldRef} className={styles.fieldFade}>
                <AsciiField mode="ambient" className={styles.field} />
            </div>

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
                ref={cardRef}
                className={styles.card}
                data-field-cover
                aria-label={copy.detailsLabel}
                data-menu-open={open}
                style={{ '--menu-items': menuItems.length } as CSSProperties}
            >
                <header className={styles.header}>
                    <div className={styles.leading}>
                        <button
                            className={`${portfolioStyles.menuToggle} ${styles.backButton}`}
                            type="button"
                            aria-label={copy.menuBack}
                            tabIndex={menuOpen ? -1 : undefined}
                            onClick={goBack}
                        >
                            <ArrowLeft aria-hidden="true" />
                        </button>
                        <ColumnMenuToggle
                            open={menuOpen}
                            openLabel={copy.menuOpen}
                            closeLabel={copy.menuClose}
                            onToggle={() => setMenuOpen(current => !current)}
                        />
                    </div>
                    <Link href={localeRoot} className={styles.brand} aria-label={copy.homeLabel}>
                        <Image src="/logotipo.svg" alt="" width={519} height={92} priority />
                    </Link>
                    <CardCollapseToggle className={styles.collapse} inert={menuOpen} />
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
                ref={footerRef}
                className={styles.footer}
                data-field-cover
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

export type CardLink = { href: string; title: string; meta?: string; external?: boolean; mark?: string };

/** A titled inset grouped list of links, each row ending in a chevron or, when it leaves the site, an outward arrow. */
export function CardLinks({ label, links, empty, nav = false }: { label?: string; links: CardLink[]; empty?: string; nav?: boolean }) {
    const Wrapper = nav ? 'nav' : 'section';
    return (
        <Wrapper className={styles.section} aria-label={nav ? label : undefined}>
            {label ? <p className={styles.sectionLabel}>{label}</p> : null}
            {links.length > 0 ? (
                <ul className={styles.group}>
                    {links.map(link => {
                        const linkClass = link.mark ? `${styles.link} ${styles.linkWithMark}` : styles.link;
                        const content = (
                            <>
                                {link.mark ? <Image className={styles.linkMark} src={link.mark} alt="" width={72} height={72} /> : null}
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
                                    <a className={linkClass} href={link.href} target="_blank" rel="noreferrer me">{content}</a>
                                ) : (
                                    <Link className={linkClass} href={link.href}>{content}</Link>
                                )}
                            </li>
                        );
                    })}
                </ul>
            ) : empty ? <p className={styles.empty}>{empty}</p> : null}
        </Wrapper>
    );
}

/** Vertical rhythm for the card's sections. */
export function CardStack({ children }: { children: ReactNode }) {
    return <div className={styles.stack}>{children}</div>;
}

/** A project at a glance: its mark, name and role, its state and the way to open it. */
export function CardIdentity({
    mark,
    name,
    subtitle,
    status,
    open,
}: {
    mark?: string;
    name: string;
    subtitle: string;
    status?: string;
    open?: { href: string; label: string };
}) {
    return (
        <section>
            <div className={styles.identity}>
                {mark ? <Image className={styles.identityMark} src={mark} alt="" width={128} height={128} /> : null}
                <div>
                    <p className={styles.identityName}>{name}</p>
                    <p className={styles.identityRole}>{subtitle}</p>
                    {status ? <span className={styles.pill}>{status}</span> : null}
                </div>
            </div>
            {open ? (
                <div className={styles.identityActions}>
                    <a className={`${portfolioStyles.aboutMeLink} ${styles.open}`} href={open.href} target="_blank" rel="noreferrer">
                        <span>{open.label}</span>
                        <ArrowUpRight aria-hidden="true" />
                    </a>
                </div>
            ) : null}
        </section>
    );
}

/** Labelled rows of tags inside one tinted block. */
export function CardTags({ rows, label }: { rows: Array<{ label: string; tags: string[] }>; label?: string }) {
    return (
        <dl className={styles.tagRows} aria-label={label}>
            {rows.map(row => (
                <div className={styles.tagRow} key={row.label}>
                    <dt>{row.label}</dt>
                    <dd>
                        {row.tags.map(tag => <span className={styles.tag} key={tag}>{tag}</span>)}
                    </dd>
                </div>
            ))}
        </dl>
    );
}

/** A person at a glance, like a contact card: a round avatar with the name and role. */
export function CardProfile({ src, alt, name, role }: { src: string; alt: string; name: string; role: string }) {
    return (
        <section className={styles.profile}>
            <span className={styles.avatar}>
                <Image src={src} alt={alt} width={192} height={192} priority sizes="6rem" />
            </span>
            <p className={styles.identityName}>{name}</p>
            <p className={styles.identityRole}>{role}</p>
        </section>
    );
}
