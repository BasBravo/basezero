'use client';

import { CardBackLinks, CardFacts, CardLinks, CardStack, SiteCard, type CardFact } from '@/features/portfolio/components/SiteCard';
import type { ArticlesIndexCopy } from './ArticlesIndexPage';
import styles from './article.module.css';

type Props = {
    locale: string;
    copy: ArticlesIndexCopy;
    count: string;
    latest: string;
    rssHref?: string;
};

/** The archive's facts, its feed and the way back: the card on desktop, the end of the list on mobile. */
function Archive({ locale, copy, count, latest, rssHref }: Props) {
    const facts: CardFact[] = [{ label: copy.archiveLabel, value: count }];
    if (latest) facts.push({ value: latest });

    return (
        <CardStack>
            <CardFacts label={copy.detailsLabel} facts={facts} />
            {rssHref ? <CardLinks links={[{ href: rssHref, title: copy.rss, external: true }]} /> : null}
            <CardBackLinks links={[{ href: `/${locale}`, label: copy.backToStudio }]} />
        </CardStack>
    );
}

/** Mobile only: the card's details after the last entry of the list. */
export function ArticlesIndexEnd(props: Props) {
    return (
        <footer className={styles.mobileArticleEnd}>
            <Archive {...props} />
        </footer>
    );
}

export function ArticlesIndexSidebar(props: Props) {
    const { locale, copy } = props;

    return (
        <>
            <SiteCard locale={locale} copy={copy} backHref={`/${locale}`}>
                <Archive {...props} />
            </SiteCard>

            <div className={styles.mobileArticleIntro}>
                <section className={styles.articleDetails}>
                    <p className={styles.mobileArticleTitle} aria-hidden="true">{copy.title}</p>
                    <p className={styles.sidebarDescription}>{copy.lead}</p>
                </section>
            </div>
        </>
    );
}
