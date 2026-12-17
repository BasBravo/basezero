import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { CONTACT_EMAIL } from '../lib/contact';
import styles from './portfolio.module.css';

/**
 * Phone only: where every page ends, quietly. On desktop the card's footer
 * carries the same two things; on a phone they close the page instead of
 * holding a bar on screen.
 */
export function SiteFooter({ contactAction, aboutHref }: { contactAction: string; aboutHref: string }) {
    return (
        <footer className={styles.siteFooter}>
            <Link href={aboutHref}>Bas Bravo</Link>
            <a href={`mailto:${CONTACT_EMAIL}`}>
                {contactAction}
                <ArrowUpRight aria-hidden="true" />
            </a>
        </footer>
    );
}
