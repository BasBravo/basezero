'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { Icon } from '@/components/ui/icon';
import type { ArticleSummary } from '@/features/articles/types';
import type { PortfolioProject } from '@/content/portfolio-projects';
import { AsciiField } from './AsciiField';
import { ColumnMenuPanel, ColumnMenuToggle } from './ColumnMenu';
import { FadeInTitle } from './FadeInTitle';
import { GrowthNarrative } from './GrowthNarrative';
import { PortfolioScrollbar } from './PortfolioScrollbar';
import { TerminalAbout } from './TerminalAbout';
import styles from './portfolio.module.css';

export type PortfolioCopy = {
    locale: string;
    navWork: string;
    workTitle: string;
    workBody: string;
    projectsViewAll: string;
    projectsHref: string;
    introTitle: string;
    introBody: string;
    introViewWork: string;
    openProject: string;
    contactAction: string;
    themeToggle: string;
    menuOpen: string;
    menuClose: string;
    menuLabel: string;
    menuHome: string;
    menuWork: string;
    menuAbout: string;
    menuArticles: string;
    menuContact: string;
    menuMe: string;
    aboutMeLink: string;
    aboutMeHref: string;
    scrollbar: string;
    aboutTitle: string;
    aboutParagraphs: string[];
    articlesTitle: string;
    articlesBody: string;
    readArticle: string;
    articlesViewAll: string;
    articlesHref: string;
    farewellTitle: string;
    farewellBody: string;
    copyEmail: string;
    emailCopied: string;
    processLabel: string;
    processSteps: Array<{
        number: string;
        title: string;
        body: string;
    }>;
};

const CONTACT_EMAIL = 'hello@basezero.dev';

type PortfolioExperienceProps = {
    copy: PortfolioCopy;
    projects: PortfolioProject[];
    articles: ArticleSummary[];
};

function formatArticleDate(date: string, locale: string) {
    return new Intl.DateTimeFormat(locale === 'es' ? 'es-ES' : 'en-US', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        timeZone: 'UTC',
    }).format(new Date(`${date}T00:00:00Z`));
}

/**
 * The text scrolls with the page but must only show inside the floating panel,
 * between its header and its footer, so its clip follows that fixed band on
 * every scroll.
 */
function useClipToPanel(panelRef: React.RefObject<HTMLElement | null>, contentRef: React.RefObject<HTMLElement | null>) {
    useEffect(() => {
        const panel = panelRef.current;
        const content = contentRef.current;
        if (!panel || !content) return;
        let frame = 0;

        function update() {
            frame = 0;
            if (getComputedStyle(panel!).display === 'none') {
                content!.style.clipPath = '';
                return;
            }
            const box = panel!.getBoundingClientRect();
            const rect = content!.getBoundingClientRect();
            const style = getComputedStyle(panel!);
            const headerSpace = parseFloat(style.paddingTop) || 0;
            const footerSpace = parseFloat(style.paddingBottom) || 0;
            const top = Math.max(0, box.top + headerSpace - rect.top);
            const bottom = Math.max(0, rect.bottom - (box.bottom - footerSpace));
            const left = Math.max(0, box.left - rect.left);
            const right = Math.max(0, rect.right - box.right);
            content!.style.clipPath = `inset(${top}px ${right}px ${bottom}px ${left}px)`;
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
            content.style.clipPath = '';
        };
    }, [panelRef, contentRef]);
}

export function PortfolioExperience({ copy, projects, articles }: PortfolioExperienceProps) {
    const [menuOpen, setMenuOpen] = useState(false);
    const [emailCopied, setEmailCopied] = useState(false);
    const panelRef = useRef<HTMLDivElement>(null);
    const workRef = useRef<HTMLElement>(null);
    useClipToPanel(panelRef, workRef);

    function toggleTheme() {
        const currentTheme = document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
        const nextTheme = currentTheme === 'dark' ? 'light' : 'dark';
        document.documentElement.dataset.theme = nextTheme;
        document.documentElement.style.colorScheme = nextTheme;
        try {
            window.localStorage.setItem('basezero-theme', nextTheme);
        } catch {
            // The visual preference still applies for the current session.
        }
    }

    async function copyEmailAddress() {
        await navigator.clipboard.writeText(CONTACT_EMAIL);
        setEmailCopied(true);
        window.setTimeout(() => setEmailCopied(false), 1800);
    }

    function openMailComposer() {
        window.location.href = `mailto:${CONTACT_EMAIL}`;
    }

    return (
        <div id="top" className={styles.siteShell} data-menu-open={menuOpen ? 'true' : undefined}>
            <a href="#content" className={styles.skipLink}>
                {copy.locale === 'es' ? 'Saltar al contenido' : 'Skip to content'}
            </a>

            <PortfolioScrollbar label={copy.scrollbar} />

            <button
                className={styles.themeToggle}
                type="button"
                onClick={toggleTheme}
                aria-label={copy.themeToggle}
            >
                <Icon name="light_mode" className={styles.themeIconLight} />
                <Icon name="dark_mode" className={styles.themeIconDark} />
            </button>

            <aside className={styles.sidebar} aria-label="Basezero">
                <header className={styles.sidebarHeader}>
                    <ColumnMenuToggle
                        open={menuOpen}
                        openLabel={copy.menuOpen}
                        closeLabel={copy.menuClose}
                        onToggle={() => setMenuOpen((current) => !current)}
                    />
                    <a
                        href={`/${copy.locale}#top`}
                        className={styles.brand}
                        aria-label={menuOpen ? copy.menuClose : copy.menuOpen}
                        aria-expanded={menuOpen}
                        aria-controls="column-menu"
                        onClick={(event) => {
                            event.preventDefault();
                            setMenuOpen((current) => !current);
                        }}
                    >
                        <Image
                            className={styles.brandFull}
                            src="/logotipo.svg"
                            alt=""
                            width={519}
                            height={92}
                            priority
                        />
                    </a>
                </header>
                <div className={styles.sidebarTop}>
                    <ColumnMenuPanel
                        open={menuOpen}
                        label={copy.menuLabel}
                        items={[
                            { href: '#top', label: copy.menuHome },
                            { href: '#work', label: copy.menuWork },
                            ...(articles.length > 0 ? [{ href: '#articles', label: copy.menuArticles }] : []),
                            { href: '#about', label: copy.menuAbout },
                            { href: copy.aboutMeHref, label: copy.menuMe },
                            { href: '#contact', label: copy.menuContact },
                        ]}
                        onNavigate={() => setMenuOpen(false)}
                    />
                </div>
                <div className={styles.sidebarBottom}>
                    <Link className={styles.socialLink} href={copy.aboutMeHref}>
                        Bas Bravo
                    </Link>
                    <a className={styles.contactAction} href={`mailto:${CONTACT_EMAIL}`}>
                        <span>{copy.contactAction}</span>
                        <Icon name="arrow_outward" />
                    </a>
                </div>
            </aside>


            <main id="content" className={styles.contentColumn}>
                <section id="growth" className={styles.growthSection}>
                    <GrowthNarrative
                        introTitle={copy.introTitle}
                        introBody={copy.introBody}
                        introViewWork={copy.introViewWork}
                        processLabel={copy.processLabel}
                        processSteps={copy.processSteps}
                    />
                    <AsciiField />
                    <div ref={panelRef} className={styles.panel} aria-hidden="true" />
                    <div className={styles.stickyStage} />
                </section>

                <section ref={workRef} id="work" className={styles.workSection}>
                    <header className={styles.workIntro}>
                        <FadeInTitle className={styles.projectsTitle}>{copy.workTitle}</FadeInTitle>
                        <p className={styles.projectsBody}>{copy.workBody}</p>
                    </header>
                    <ul id="projects" className={styles.projectList} aria-label={copy.navWork}>
                        {projects.map((project) => (
                            <li key={project.id}>
                                <Link
                                    className={styles.project}
                                    href={project.caseStudyHref ?? project.url}
                                    aria-label={`${copy.openProject}: ${project.name}`}
                                >
                                    <span className={styles.projectName}>{project.name}</span>
                                    <span className={styles.projectDescription}>{project.description}</span>
                                    <span className={styles.projectMeta}>
                                        {project.facets.join(' · ')}
                                        <span className={styles.projectYear}>{project.year}</span>
                                    </span>
                                    <Icon name="arrow_outward" className={styles.articleArrow} />
                                </Link>
                            </li>
                        ))}
                    </ul>
                    <Link className={styles.aboutMeLink} href={copy.projectsHref}>
                        {copy.projectsViewAll}
                        <Icon name="arrow_forward" />
                    </Link>

                    {articles.length > 0 ? (
                        <section id="articles" className={styles.articlesSection}>
                            <header className={styles.articlesIntro}>
                                <FadeInTitle className={styles.articlesTitle}>{copy.articlesTitle}</FadeInTitle>
                                <p className={styles.articlesBody}>{copy.articlesBody}</p>
                            </header>
                            <ul className={styles.projectList} aria-label={copy.menuArticles}>
                                {articles.map((article) => (
                                    <li key={article.slug}>
                                        <Link
                                            className={styles.project}
                                            href={article.href}
                                            aria-label={`${copy.readArticle}: ${article.title}`}
                                        >
                                            <span className={styles.projectName}>{article.title}</span>
                                            <span className={styles.projectMeta}>
                                                {article.category} · {formatArticleDate(article.date, copy.locale)}
                                            </span>
                                            <Icon name="arrow_outward" className={styles.articleArrow} />
                                        </Link>
                                    </li>
                                ))}
                            </ul>
                            <Link className={styles.aboutMeLink} href={copy.articlesHref}>
                                {copy.articlesViewAll}
                                <Icon name="arrow_forward" />
                            </Link>
                        </section>
                    ) : null}

                    <TerminalAbout
                        title={copy.aboutTitle}
                        paragraphs={copy.aboutParagraphs}
                    />
                    <Link className={styles.aboutMeLink} href={copy.aboutMeHref}>
                        <span>{copy.aboutMeLink}</span>
                        <Icon name="arrow_outward" />
                    </Link>

                    <section id="contact" className={styles.farewellSection}>
                        <FadeInTitle className={styles.farewellTitle}>{copy.farewellTitle}</FadeInTitle>
                        <p className={styles.farewellBody}>{copy.farewellBody}</p>
                        <div className={styles.farewellActions} role="group">
                            <button
                                className={`${styles.farewellAction} ${styles.farewellContact}`}
                                type="button"
                                onClick={openMailComposer}
                            >
                                {copy.contactAction}
                            </button>
                            <button
                                className={`${styles.farewellAction} ${styles.farewellCopy}`}
                                type="button"
                                aria-label={emailCopied ? copy.emailCopied : copy.copyEmail}
                                aria-live="polite"
                                onClick={() => void copyEmailAddress()}
                            >
                                {emailCopied
                                    ? <Icon name="check" />
                                    : <Icon name="content_copy" />}
                            </button>
                        </div>
                    </section>
                </section>
            </main>
        </div>
    );
}
