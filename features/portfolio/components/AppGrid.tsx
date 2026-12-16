import Image from 'next/image';
import Link from 'next/link';
import styles from './app-grid.module.css';

export type AppGridItem = {
    href: string;
    name: string;
    /** Path to the app icon; without one the first letter stands in. */
    mark?: string;
    /** Accessible name when it should say more than the visible label. */
    label?: string;
};

const COLUMNS = 4;

/**
 * Projects as a phone's home screen: rounded app icons in a grid, each name
 * centred below. The last row is filled with empty dashed slots, room for
 * the projects still to come.
 */
export function AppGrid({ items, label, id }: { items: AppGridItem[]; label?: string; id?: string }) {
    const slots = (COLUMNS - (items.length % COLUMNS)) % COLUMNS;

    return (
        <ul id={id} className={styles.grid} aria-label={label}>
            {items.map(item => (
                <li key={item.href}>
                    <Link className={styles.app} href={item.href} aria-label={item.label}>
                        <span className={styles.icon}>
                            {item.mark ? (
                                <Image src={item.mark} alt="" width={128} height={128} />
                            ) : (
                                <span className={styles.letter} aria-hidden="true">{item.name.charAt(0)}</span>
                            )}
                        </span>
                        <span className={styles.name}>{item.name}</span>
                    </Link>
                </li>
            ))}
            {Array.from({ length: slots }, (_, index) => (
                <li key={`slot-${index}`} className={styles.slot} aria-hidden="true">
                    <span className={styles.slotIcon} />
                </li>
            ))}
        </ul>
    );
}
