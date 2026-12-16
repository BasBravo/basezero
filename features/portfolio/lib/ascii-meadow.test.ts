import { describe, expect, it } from 'vitest';
import {
    BUILD_BAND,
    FRONT_JAG,
    coverCrop,
    frontOffsets,
    glyphForTone,
    inkColor,
    progressForCoverage,
    revealedRows,
    HALO_RADIUS,
    haloFalloff,
    videoTimeFor,
    toneFor,
} from './ascii-meadow';

describe('coverCrop', () => {
    it('crops the height of a tall image for a wide view, keeping the focus band', () => {
        const crop = coverCrop(736, 1240, 1200, 800, 0.5, 0.7);
        expect(crop.sw).toBe(736);
        expect(crop.sw / crop.sh).toBeCloseTo(1200 / 800);
        expect(crop.sy).toBeCloseTo((1240 - crop.sh) * 0.7);
    });

    it('crops the width for a view narrower than the image, keeping the focus', () => {
        const crop = coverCrop(1672, 941, 600, 800, 0.75);
        expect(crop.sh).toBe(941);
        expect(crop.sw / crop.sh).toBeCloseTo(600 / 800);
        expect(crop.sx).toBeCloseTo((1672 - crop.sw) * 0.75);
    });
});

describe('reveal front', () => {
    const rows = 80;
    const offsets = frontOffsets(200);

    it('keeps the jitter inside its range', () => {
        for (const offset of offsets) {
            expect(offset).toBeGreaterThanOrEqual(0);
            expect(offset).toBeLessThanOrEqual(FRONT_JAG);
        }
    });

    it('shows nothing at the top of the page, not even the build band', () => {
        for (const offset of offsets) expect(revealedRows(rows, 0, offset) + BUILD_BAND).toBeLessThanOrEqual(0);
    });

    it('starts building with the first stretch of scroll', () => {
        for (const offset of offsets) expect(revealedRows(rows, 0.06, offset) + BUILD_BAND).toBeGreaterThan(0);
    });

    it('rises from the ground as the page scrolls', () => {
        const at = (progress: number) => revealedRows(rows, progress, offsets[10]);
        expect(at(0.3)).toBeGreaterThan(0);
        expect(at(0.3)).toBeLessThan(rows);
        expect(at(0.6)).toBeGreaterThan(at(0.3));
    });

    it('has rebuilt every column by the end', () => {
        for (const offset of offsets) expect(revealedRows(rows, 1, offset)).toBeGreaterThanOrEqual(rows);
    });
});

describe('glyphs', () => {
    it('inverts ink between light and dark paper', () => {
        expect(toneFor(0.9, 0.3, 0.9, false)).toBeCloseTo(0);
        expect(toneFor(0.9, 0.3, 0.9, true)).toBeGreaterThan(toneFor(0.3, 0.3, 0.9, true));
    });

    it('keeps paper-coloured cells close to the paper on light paper', () => {
        const paper = [242, 238, 230] as const;
        expect(inkColor(242, 238, 230, false, paper)).toBe('rgb(242,238,230)');
        expect(inkColor(40, 40, 40, false, paper)).toBe('rgb(30,30,30)');
    });

    it('never leaves a cell blank, even for the palest paint', () => {
        expect(glyphForTone(0).trim()).not.toBe('');
        expect(glyphForTone(1)).toBe('@');
    });
});

describe('video timing', () => {
    it('finds when the scene covers half of the view', () => {
        const rows = 80;
        const start = progressForCoverage(rows, 0.5);
        expect(revealedRows(rows, start, FRONT_JAG / 2)).toBeCloseTo(40, 0);
        expect(start).toBeGreaterThan(0);
        expect(start).toBeLessThan(1);
    });

    it('holds the first frame until the start, then plays to the end', () => {
        expect(videoTimeFor(0.2, 0.4, 10)).toBe(0);
        expect(videoTimeFor(0.4, 0.4, 10)).toBe(0);
        expect(videoTimeFor(0.7, 0.4, 10)).toBeCloseTo(5);
        expect(videoTimeFor(1, 0.4, 10)).toBeCloseTo(10);
    });
});

describe('cursor halo', () => {
    it('glows most under the cursor and fades smoothly to its edge', () => {
        expect(haloFalloff(0)).toBe(1);
        expect(haloFalloff(HALO_RADIUS * 0.5)).toBeGreaterThan(haloFalloff(HALO_RADIUS * 0.8));
        expect(haloFalloff(HALO_RADIUS * 0.95)).toBeLessThan(0.02);
        expect(haloFalloff(HALO_RADIUS)).toBe(0);
        expect(haloFalloff(HALO_RADIUS * 2)).toBe(0);
    });
});
