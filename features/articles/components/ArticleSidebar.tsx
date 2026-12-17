'use client';

import { SiteFooter } from '@/features/portfolio/components/SiteFooter';
import { getAboutPath } from '@/features/about/lib/paths';
import { CardFacts, CardLinks, CardStack, SiteCard } from '@/features/portfolio/components/SiteCard';
import { getArticlesPath } from '../lib/paths';
import type { Article, ArticleSummary } from '../types';
import type { ArticlePageCopy } from './ArticlePage';
import styles from './article.module.css';

type ArticleSidebarProps = {
    article: Article;
    otherArticles: ArticleSummary[];
    formattedDate: string;
    copy: ArticlePageCopy;
};

/** The facts, the other articles and the ways out: the card on desktop, the end of the article on mobile. */
function ArticleDetails({ article, otherArticles, formattedDate, copy }: ArticleSidebarProps) {
    const publicationNumberBySlug = new Map(
        [...otherArticles, article]
            .sort((first, second) => first.date.localeCompare(second.date) || first.slug.localeCompare(second.slug))
            .map((publishedArticle, index) => [publishedArticle.slug, String(index + 1).padStart(2, '0')]),
    );

    return (
        <CardStack>
            <CardFacts
                label={copy.detailsLabel}
                facts={[
                    { label: copy.writtenBy, value: article.author },
                    { label: copy.publishedLabel, value: formattedDate },
                    { label: copy.readingLabel, value: copy.readingTime },
                    { label: copy.categoryLabel, value: article.category },
                ]}
            />
            <CardLinks
                nav
                label={copy.otherArticles}
                empty={copy.noOtherArticles}
                links={otherArticles.map(otherArticle => ({
                    href: otherArticle.href,
                    title: otherArticle.title,
                    meta: publicationNumberBySlug.get(otherArticle.slug),
                }))}
            />
        </CardStack>
    );
}

/** Mobile only: the card's details after the last line of the article. */
export function ArticleEnd(props: ArticleSidebarProps) {
    return (
        <footer className={styles.mobileArticleEnd}>
            <ArticleDetails {...props} />
            <SiteFooter contactAction={props.copy.contactAction} aboutHref={getAboutPath(props.article.locale === 'en' ? 'en' : 'es')} />
        </footer>
    );
}

export function ArticleSidebar(props: ArticleSidebarProps) {
    const { article, copy } = props;

    return (
        <>
            <SiteCard locale={article.locale} copy={copy} backHref={getArticlesPath(article.locale)}>
                <ArticleDetails {...props} />
            </SiteCard>

            <div className={styles.mobileArticleIntro}>
                <section className={styles.articleDetails}>
                    <p className={styles.mobileArticleTitle} aria-hidden="true">{article.title}</p>
                    <p className={styles.sidebarDescription}>{article.description}</p>
                </section>
            </div>
        </>
    );
}
