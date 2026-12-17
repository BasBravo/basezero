'use client';

import { SiteFooter } from '@/features/portfolio/components/SiteFooter';
import { getAboutPath } from '@/features/about/lib/paths';
import Image from 'next/image';
import { projectMarks } from '@/content/project-marks';
import styles from '@/features/articles/components/article.module.css';
import { AppGrid } from '@/features/portfolio/components/AppGrid';
import { CardIdentity, CardStack, CardTags, SiteCard } from '@/features/portfolio/components/SiteCard';
import cardStyles from '@/features/portfolio/components/site-card.module.css';
import type { CaseStudy, CaseStudySummary } from '../types';
import type { CaseStudyPageCopy } from './CaseStudyPage';

type CaseStudySidebarProps = {
    study: CaseStudy;
    others: CaseStudySummary[];
    copy: CaseStudyPageCopy;
};

/** The project's facts, the other projects and the way back: the card on desktop, the end of the page on mobile. */
function CaseStudyDetails({ study, others, copy }: CaseStudySidebarProps) {
    return (
        <CardStack>
            <CardIdentity
                mark={projectMarks[study.slug]}
                name={study.name}
                subtitle={study.role}
                status={`${study.year} · ${study.status}`}
                open={study.url ? { href: study.url, label: copy.visit } : undefined}
            />
            <CardTags
                label={copy.detailsLabel}
                rows={[
                    { label: copy.typeLabel, tags: study.facets },
                    { label: copy.stackLabel, tags: study.stack },
                ]}
            />
            <nav className={cardStyles.section} aria-label={copy.otherProjects}>
                <p className={cardStyles.sectionLabel}>{copy.otherProjects}</p>
                <AppGrid
                    items={others.map(other => ({
                        href: other.href,
                        name: other.name,
                        mark: projectMarks[other.slug],
                    }))}
                />
            </nav>
        </CardStack>
    );
}

/** Mobile only: the card's details after the last line of the case study. */
export function CaseStudyEnd(props: CaseStudySidebarProps) {
    return (
        <footer className={styles.mobileArticleEnd}>
            <CaseStudyDetails {...props} />
            <SiteFooter contactAction={props.copy.contactAction} aboutHref={getAboutPath(props.study.locale === 'en' ? 'en' : 'es')} />
        </footer>
    );
}

export function CaseStudySidebar(props: CaseStudySidebarProps) {
    const { study, copy } = props;

    return (
        <>
            <SiteCard locale={study.locale} copy={copy} backHref={`/${study.locale}#work`}>
                <CaseStudyDetails {...props} />
            </SiteCard>

            <div className={styles.mobileArticleIntro}>
                <section className={styles.articleDetails}>
                    {projectMarks[study.slug] ? <Image className={styles.mobileCaseStudyMark} src={projectMarks[study.slug]} alt="" width={80} height={80} priority /> : null}
                    <p className={styles.mobileArticleTitle} aria-hidden="true">{study.name}</p>
                    <p className={styles.sidebarDescription}>{study.description}</p>
                </section>
            </div>
        </>
    );
}
