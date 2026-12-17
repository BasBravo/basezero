import { describe, expect, it } from 'vitest';
import {
    BUILD_BAND,
    FLOWER_CENTER,
    FLOWER_SPAN,
    FRONT_JAG,
    UPRIGHT_SCENE_SHARE,
    coverCrop,
    sceneLayout,
    frontOffsets,
    glyphForTone,
    inkColor,
    progressForCoverage,
    revealedRows,
    FADE_END,
    FADE_START,
    PUSH_DISTANCE,
    PUSH_RADIUS,
    decodeTimesFor,
    fadeFor,
    pushFor,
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

describe('sceneLayout', () => {
    it('covers a wide view, as before', () => {
        const layout = sceneLayout(1280, 720, 1440, 900, false, 0.75);
        expect(layout).toMatchObject({ dx: 0, dy: 0, dw: 1440, dh: 900 });
        expect(layout.crop).toEqual(coverCrop(1280, 720, 1440, 900, 0.75));
    });

    it('stands the flower on the foot of an upright phone, as wide as the view', () => {
        const layout = sceneLayout(1280, 720, 375, 812, true);
        expect(layout.dw).toBe(375);
        expect(layout.dy + layout.dh).toBeCloseTo(812);
        expect(layout.crop.sw).toBeCloseTo(1280 * FLOWER_SPAN);
        expect(layout.crop.sh).toBe(720);
        expect(layout.crop.sx + layout.crop.sw / 2).toBeCloseTo(1280 * FLOWER_CENTER);
        expect(layout.dw / layout.dh).toBeCloseTo(layout.crop.sw / layout.crop.sh);
    });

    it('caps the scene on a tall tablet and widens the cut to keep the view covered', () => {
        const layout = sceneLayout(1280, 720, 768, 1024, true);
        expect(layout.dh).toBeCloseTo(1024 * UPRIGHT_SCENE_SHARE);
        expect(layout.dw).toBe(768);
        expect(layout.crop.sw).toBeGreaterThan(1280 * FLOWER_SPAN);
        expect(layout.crop.sx).toBeGreaterThanOrEqual(0);
        expect(layout.crop.sx + layout.crop.sw).toBeLessThanOrEqual(1280);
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

describe('cursor push', () => {
    it('moves the glyphs nearest the cursor most and fades to nothing at its reach', () => {
        expect(pushFor(0)).toBe(0);
        expect(pushFor(12)).toBeGreaterThan(pushFor(36));
        expect(pushFor(36)).toBeGreaterThan(pushFor(60));
        expect(pushFor(PUSH_RADIUS * 0.95)).toBeLessThan(PUSH_DISTANCE * 0.02);
        expect(pushFor(PUSH_RADIUS)).toBe(0);
        expect(pushFor(PUSH_RADIUS * 2)).toBe(0);
    });

    it('stays subtle: never more than about a glyph', () => {
        for (let distance = 0; distance < PUSH_RADIUS; distance += 0.5) {
            expect(pushFor(distance)).toBeLessThanOrEqual(PUSH_DISTANCE);
        }
    });
});

describe('inner page fade', () => {
    it('shows every glyph above the fade and none below it', () => {
        expect(fadeFor(0, 0, 0)).toBe(1);
        expect(fadeFor(FADE_START, 0, 0)).toBe(1);
        expect(fadeFor(FADE_END, 1, 1)).toBe(0);
        expect(fadeFor(0.95, 0.99, 0.99)).toBe(0);
    });

    it('drops glyphs at their own depth and thins those that remain', () => {
        const middle = (FADE_START + FADE_END) / 2;
        expect(fadeFor(middle, 0.1, 0.1)).toBe(0);
        expect(fadeFor(middle, 0.9, 0.9)).toBeGreaterThan(0);
        expect(fadeFor(middle, 0.9, 0.9)).toBeLessThan(1);
    });

    it('loses more glyphs the deeper it goes', () => {
        const shown = (depth: number) => {
            let count = 0;
            for (let noise = 0; noise < 1; noise += 0.05) {
                for (let step = 0; step < 1; step += 0.05) if (fadeFor(depth, noise, step) > 0) count += 1;
            }
            return count;
        };
        expect(shown(0.65)).toBeGreaterThan(shown(0.72));
        expect(shown(0.72)).toBeGreaterThan(shown(0.8));
    });
});

describe('page decode', () => {
    it('starts every glyph within the break-up and settles none at once', () => {
        for (let depth = 0; depth <= 1; depth += 0.1) {
            for (let noise = 0; noise <= 1; noise += 0.1) {
                const { start, settle } = decodeTimesFor(depth, noise);
                expect(start).toBeGreaterThanOrEqual(0);
                expect(start).toBeLessThanOrEqual(1);
                expect(settle).toBeGreaterThanOrEqual(0.15);
                expect(settle).toBeLessThanOrEqual(1);
            }
        }
    });

    it('reaches the top of the view before the foot, glyph for glyph', () => {
        expect(decodeTimesFor(0, 0.5).start).toBeLessThan(decodeTimesFor(1, 0.5).start);
        expect(decodeTimesFor(0, 0.5).settle).toBeLessThan(decodeTimesFor(1, 0.5).settle);
    });
});
