'use client';

import { SiteFooter } from '@/features/portfolio/components/SiteFooter';
import { getAboutPath } from '../lib/paths';
import Image from 'next/image';
import articleStyles from '@/features/articles/components/article.module.css';
import { CardLinks, CardProfile, CardStack, SiteCard } from '@/features/portfolio/components/SiteCard';
import type { AboutPageCopy, AboutSocialLink } from './AboutPage';
import styles from './about.module.css';

type AboutSidebarProps = {
    locale: string;
    copy: AboutPageCopy;
    socialLinks: AboutSocialLink[];
};

/** The role, and the social links: the card on desktop, the end of the page on mobile. */
function AboutDetails({ copy, socialLinks, withPortrait = false }: AboutSidebarProps & { withPortrait?: boolean }) {
    return (
        <CardStack>
            {withPortrait ? (
                <CardProfile
                    src="/about/bas-bravo.jpg"
                    alt={copy.portraitAlt}
                    name={copy.title}
                    role={copy.role}
                />
            ) : null}
            <CardLinks
                links={socialLinks.map(link => ({ href: link.href, title: link.label, meta: link.handle, external: true }))}
            />
        </CardStack>
    );
}

/** Mobile only: the card's details after the last section. */
export function AboutEnd(props: AboutSidebarProps) {
    return (
        <footer className={articleStyles.mobileArticleEnd}>
            <AboutDetails {...props} />
            <SiteFooter contactAction={props.copy.contactAction} aboutHref={getAboutPath(props.locale === 'en' ? 'en' : 'es')} />
        </footer>
    );
}

export function AboutSidebar(props: AboutSidebarProps) {
    const { locale, copy } = props;

    return (
        <>
            <SiteCard locale={locale} copy={copy} backHref={`/${locale}`}>
                <AboutDetails {...props} withPortrait />
            </SiteCard>

            <div className={articleStyles.mobileArticleIntro}>
                <section className={articleStyles.articleDetails}>
                    <span className={styles.portrait}>
                        <Image
                            src="/about/bas-bravo.jpg"
                            alt={copy.portraitAlt}
                            width={336}
                            height={336}
                            sizes="7rem"
                        />
                    </span>
                    <p className={articleStyles.mobileArticleTitle} aria-hidden="true">{copy.title}</p>
                    <p className={articleStyles.sidebarDescription}>{copy.lead}</p>
                </section>
            </div>
        </>
    );
}
