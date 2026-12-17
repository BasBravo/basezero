import Image from 'next/image';
import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { CONTACT_EMAIL } from '../lib/contact';
import styles from './portfolio.module.css';

/**
 * Phone only: where every page ends. On desktop the card's footer carries the
 * same things; on a phone they close the page instead of holding a bar.
 */
export function SiteFooter({ contactAction, aboutHref }: { contactAction: string; aboutHref: string }) {
    return (
        <footer className={styles.siteFooter}>
            <span className={styles.siteFooterMark} aria-hidden="true">
                <Image src="/logotipo.svg" alt="" width={519} height={92} />
            </span>
            <a className={styles.farewellContact} href={`mailto:${CONTACT_EMAIL}`}>
                <span>{contactAction}</span>
                <ArrowUpRight aria-hidden="true" />
            </a>
            <p className={styles.siteFooterMeta}>
                <Link href={aboutHref}>Bas Bravo</Link>
                <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
            </p>
        </footer>
    );
}
