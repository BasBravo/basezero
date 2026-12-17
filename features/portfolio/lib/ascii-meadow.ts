/**
 * Landing scene: a mechanical flower bud in a painted meadow, rebuilt in coloured
 * characters from the ground up as the page scrolls. These helpers are pure so
 * the canvas component only has to draw what they decide.
 */

/** Sparse to dense: the denser the glyph, the more ink a cell carries. */
export const MEADOW_RAMP = " .',:;-~=+*icvoxzsaeuO0Q8%#&@";

/** Rows above the reveal front where glyphs are still compiling. */
export const BUILD_BAND = 6;

/** How ragged the front is, in rows, like grass growing at different heights. */
export const FRONT_JAG = 7;

/** Scroll progress at which the scene starts and finishes rebuilding. */
const REVEAL_START = 0;
const REVEAL_END = 0.82;

export type Crop = { sx: number; sy: number; sw: number; sh: number };

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

/**
 * The part of the image that covers a view without distortion. `focusX` and
 * `focusY` pick what stays in frame on the axis that gets cropped (0 left/top, 1 right/bottom).
 */
export function coverCrop(
    imageWidth: number,
    imageHeight: number,
    viewWidth: number,
    viewHeight: number,
    focusX = 0.5,
    focusY = 0.5,
): Crop {
    const imageAspect = imageWidth / imageHeight;
    const viewAspect = viewWidth / viewHeight;
    if (viewAspect > imageAspect) {
        const sh = imageWidth / viewAspect;
        return { sx: 0, sy: (imageHeight - sh) * clamp01(focusY), sw: imageWidth, sh };
    }
    const sw = imageHeight * viewAspect;
    return { sx: (imageWidth - sw) * clamp01(focusX), sy: 0, sw, sh: imageHeight };
}

/** Share of the video's width the flower fills once it is in full bloom. */
export const FLOWER_SPAN = 0.47;
/** Where the flower's stem stands across the video, 0 at the left edge and 1 at the right. */
export const FLOWER_CENTER = 0.655;
/** On a phone held upright the scene takes at most this share of the view's height. */
export const UPRIGHT_SCENE_SHARE = 0.6;

/** Where the video is cut from and where it lands in the view, in CSS pixels. */
export type SceneLayout = { crop: Crop; dx: number; dy: number; dw: number; dh: number };

/**
 * How the video sits in the view. Wide views are covered, as on desktop. On a
 * phone held upright a cover crop would keep only a sliver of the flower, so
 * the scene becomes a band as wide as the view, cut close around the flower
 * and standing on the foot of the view, where the flower grows up from.
 */
export function sceneLayout(
    videoWidth: number,
    videoHeight: number,
    viewWidth: number,
    viewHeight: number,
    upright: boolean,
    focusX = 0.5,
    focusY = 0.5,
): SceneLayout {
    if (!upright) {
        return { crop: coverCrop(videoWidth, videoHeight, viewWidth, viewHeight, focusX, focusY), dx: 0, dy: 0, dw: viewWidth, dh: viewHeight };
    }
    const dh = Math.min((viewWidth * videoHeight) / (videoWidth * FLOWER_SPAN), viewHeight * UPRIGHT_SCENE_SHARE);
    let sw = (viewWidth * videoHeight) / dh;
    let dw = viewWidth;
    if (sw >= videoWidth) {
        sw = videoWidth;
        dw = (dh * videoWidth) / videoHeight;
    }
    const sx = Math.min(Math.max(videoWidth * FLOWER_CENTER - sw / 2, 0), videoWidth - sw);
    return { crop: { sx, sy: 0, sw, sh: videoHeight }, dx: (viewWidth - dw) / 2, dy: viewHeight - dh, dw, dh };
}

/** Per-column jitter (0..FRONT_JAG) so the front rises like uneven grass, not a ruler line. */
export function frontOffsets(columns: number): Float32Array {
    const offsets = new Float32Array(columns);
    for (let column = 0; column < columns; column += 1) {
        const blade = ((Math.imul(column + 1, 2654435761) >>> 0) / 4294967296) * 0.3;
        const swell = 0.5 + 0.28 * Math.sin(column * 0.043 + 1.3) + 0.17 * Math.sin(column * 0.137 + 0.4);
        offsets[column] = clamp01(swell * 0.75 + blade) * FRONT_JAG;
    }
    return offsets;
}

/**
 * How many rows, counted from the bottom, are rebuilt in a column. Below the
 * returned value cells are settled; the next BUILD_BAND rows are compiling.
 */
export function revealedRows(rows: number, progress: number, offset: number): number {
    const t = clamp01((progress - REVEAL_START) / (REVEAL_END - REVEAL_START));
    // Ease-out: the front leaves the bottom edge with the first scroll, then settles into the top.
    const eased = 1 - (1 - t) * (1 - t);
    return eased * (rows + FRONT_JAG + BUILD_BAND) - offset - BUILD_BAND;
}

/**
 * Scroll progress at which the rebuilt scene, at its average front, covers the
 * given share of the view's height (0 bottom, 1 top).
 */
export function progressForCoverage(rows: number, share: number): number {
    const target = share * rows;
    const offset = FRONT_JAG / 2;
    let low = 0;
    let high = 1;
    for (let step = 0; step < 24; step += 1) {
        const middle = (low + high) / 2;
        if (revealedRows(rows, middle, offset) < target) low = middle;
        else high = middle;
    }
    return high;
}

/**
 * Video time for a scroll position: the first frame holds until `start`, then
 * the rest of the scroll plays the video through to its last frame.
 */
export function videoTimeFor(progress: number, start: number, duration: number): number {
    const t = clamp01((progress - start) / Math.max(1 - start, 0.001));
    return t * duration;
}

/** Perceptual luminance of an sRGB colour, 0..1. */
export function luminance(red: number, green: number, blue: number): number {
    return (0.2126 * red + 0.7152 * green + 0.0722 * blue) / 255;
}

/**
 * Glyph for a cell. On light paper darker paint takes denser glyphs; on dark
 * paper brighter paint does. A floor keeps the palest sky from vanishing.
 */
export function glyphForTone(tone: number): string {
    const level = 0.22 + 0.78 * clamp01(tone);
    return MEADOW_RAMP[Math.round(level * (MEADOW_RAMP.length - 1))];
}

/**
 * Stretches a luminance to the image's own range and turns it into ink:
 * on light paper ink is shadow, on dark paper it is light.
 */
export function toneFor(lum: number, minLum: number, maxLum: number, darkPaper: boolean): number {
    const normal = clamp01((lum - minLum) / Math.max(maxLum - minLum, 0.001));
    // On dark paper the shadowed meadow is lifted a little and the brightest sky stops short of solid glyphs.
    return darkPaper ? 0.1 + 0.58 * Math.pow(normal, 0.75) : 1 - normal;
}

/**
 * Glyph colour. Thin glyphs carry far less paint than a pixel, so the colour is
 * saturated. On dark paper it is lifted; on light paper it is pushed away from
 * the paper, so cells that match the paper (the empty background around the
 * flower) stay close to it and only the drawing itself reads as ink.
 */
export function inkColor(
    red: number,
    green: number,
    blue: number,
    darkPaper: boolean,
    paper: readonly [number, number, number] = [242, 238, 230],
): string {
    const saturation = 1.6;
    const grey = (red + green + blue) / 3;
    const saturate = (value: number) => grey + (value - grey) * saturation;
    const clamp = (value: number) => Math.round(Math.min(255, Math.max(0, value)));
    // Steps of 4, invisible on thin glyphs, so neighbouring video frames share colours and need no repaint.
    const quantise = (value: number) => Math.round(value / 4) * 4;
    if (darkPaper) {
        const lift = (value: number) => clamp(quantise(saturate(value) * 1.15));
        return `rgb(${lift(red)},${lift(green)},${lift(blue)})`;
    }
    // The flower keeps its deepened ink; cells as light as the paper fade into it.
    const paperGrey = (paper[0] + paper[1] + paper[2]) / 3;
    const weight = Math.min(1, Math.max(0, ((paperGrey - grey) / paperGrey) * 2.2));
    const ink = (value: number, base: number) => clamp(base + quantise((saturate(value) * 0.7 - base) * weight));
    return `rgb(${ink(red, paper[0])},${ink(green, paper[1])},${ink(blue, paper[2])})`;
}

/** Reach of the cursor's push over the field, in pixels. */
export const PUSH_RADIUS = 72;
/** Furthest a glyph moves aside, in pixels: about one glyph's width. */
export const PUSH_DISTANCE = 12;
/** Within this the push eases in, so the glyph right under the cursor does not flip sides as it crosses. */
const PUSH_CORE = 7;

/**
 * How far a glyph `distance` pixels from the cursor moves away from it: most
 * for the glyphs closest to the cursor, easing smoothly to nothing at the
 * edge of its reach.
 */
export function pushFor(distance: number): number {
    if (distance >= PUSH_RADIUS) return 0;
    const t = 1 - (distance / PUSH_RADIUS) ** 2;
    const core = distance / Math.hypot(distance, PUSH_CORE);
    return PUSH_DISTANCE * t * t * core;
}

/** On the inner pages the field covers the view fully down to here, as a share of its height… */
export const FADE_START = 0.6;
/** …and has dissolved completely by here. */
export const FADE_END = 0.85;

/**
 * How strongly a glyph of the inner pages' field shows, from 1 to 0, at
 * `depth` (0 at the top of the view, 1 at the bottom). Above the fade every
 * glyph shows; within it each glyph drops out at its own point, set by its
 * own `noise` and its column group's `step` (both 0..1), so the rows break
 * up unevenly and in steps, and the glyphs that remain grow fainter.
 */
export function fadeFor(depth: number, noise: number, step: number): number {
    if (depth <= FADE_START) return 1;
    if (depth >= FADE_END) return 0;
    const through = (depth - FADE_START) / (FADE_END - FADE_START);
    const dropsAt = 0.6 * noise + 0.4 * step;
    if (through >= dropsAt) return 0;
    return 1 - 0.6 * through;
}

/** From the click that leaves a page, how long the field takes to break up into scrambling glyphs, in milliseconds. */
export const ENCODE_MS = 420;
/** From the new page's arrival, how long its field takes to settle, in milliseconds. */
export const SETTLE_MS = 1200;
/** However late a glyph started, it scrambles at least this long before it settles, in milliseconds. */
export const MIN_SCRAMBLE_MS = 220;

/**
 * When a glyph of the field starts to scramble, as a share of `ENCODE_MS`
 * from the click, and when it settles into the new page, as a share of
 * `SETTLE_MS` from the page's arrival. Both run roughly from the top of the
 * view down, each glyph at its own moment, set by its `noise` (0..1).
 */
export function decodeTimesFor(depth: number, noise: number): { start: number; settle: number } {
    const down = Math.min(1, Math.max(0, depth));
    return {
        start: 0.6 * noise + 0.4 * down,
        settle: 0.15 + 0.85 * (0.6 * noise + 0.4 * down),
    };
}
