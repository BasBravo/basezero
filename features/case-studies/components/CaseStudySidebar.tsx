'use client';

import Image from 'next/image';
import { projectMarks } from '@/content/project-marks';
import styles from '@/features/articles/components/article.module.css';
import { CardBackLinks, CardFacts, CardLinks, CardStack, SiteCard } from '@/features/portfolio/components/SiteCard';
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
            <CardFacts
                label={copy.detailsLabel}
                facts={[
                    { label: copy.projectLabel, value: study.name },
                    { label: copy.yearLabel, value: `${study.year} · ${study.status}` },
                    { label: copy.roleLabel, value: study.role },
                    { label: copy.typeLabel, value: study.facets.join(' · ') },
                    { label: copy.stackLabel, value: study.stack.join(' · ') },
                ]}
            />
            {study.url ? <CardLinks links={[{ href: study.url, title: copy.visit, external: true }]} /> : null}
            <CardLinks
                nav
                label={copy.otherProjects}
                links={others.map(other => ({ href: other.href, title: other.name, meta: other.year }))}
            />
            <CardBackLinks links={[{ href: `/${study.locale}#work`, label: copy.backToWork }]} />
        </CardStack>
    );
}

/** Mobile only: the card's details after the last line of the case study. */
export function CaseStudyEnd(props: CaseStudySidebarProps) {
    return (
        <footer className={styles.mobileArticleEnd}>
            <CaseStudyDetails {...props} />
        </footer>
    );
}

export function CaseStudySidebar(props: CaseStudySidebarProps) {
    const { study, copy } = props;

    return (
        <>
            <SiteCard locale={study.locale} copy={copy}>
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
