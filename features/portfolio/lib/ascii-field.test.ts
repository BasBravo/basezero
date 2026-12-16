import { describe, expect, it } from 'vitest';
import { createRandom } from './ascii-field';

describe('createRandom', () => {
    it('repeats the same sequence for the same seed', () => {
        const a = createRandom(7);
        const b = createRandom(7);
        expect([a(), a(), a()]).toEqual([b(), b(), b()]);
    });

    it('stays in 0..1', () => {
        const random = createRandom(1);
        for (let index = 0; index < 100; index += 1) {
            const value = random();
            expect(value).toBeGreaterThanOrEqual(0);
            expect(value).toBeLessThan(1);
        }
    });
});
