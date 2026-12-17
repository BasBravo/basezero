'use client';

import { useLayoutEffect, useRef } from 'react';
import { SCRAMBLE_GLYPHS, createRandom } from '../lib/ascii-field';
import {
    BUILD_BAND,
    MEADOW_RAMP,
    frontOffsets,
    glyphForTone,
    inkColor,
    luminance,
    revealedRows,
    ENCODE_MS,
    MIN_SCRAMBLE_MS,
    SETTLE_MS,
    PUSH_RADIUS,
    decodeTimesFor,
    fadeFor,
    pushFor,
    sceneLayout,
    toneFor,
    videoTimeFor,
} from '../lib/ascii-meadow';
import styles from './portfolio.module.css';

const FONT_SIZE = 9;
const LINE_HEIGHT = 11;
const FONT = `500 ${FONT_SIZE}px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace`;
const FRAME_MS = 1000 / 30;
/** While glyphs move aside for the cursor the field draws at full rate, so they follow it smoothly. */
const PUSH_FRAME_MS = 1000 / 60;
/** The build band counts as scrolling this long after the last scroll event (they arrive about once per frame). */
const BAND_IDLE_MS = 80;

/** Any CSS colour as RGB, using the canvas to normalise it (hex, rgb() or a colour mix). */
function parseColor(value: string): [number, number, number] | null {
    const probe = document.createElement('canvas').getContext('2d');
    if (!probe) return null;
    probe.fillStyle = value;
    const match = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(probe.fillStyle);
    if (!match) return null;
    return [parseInt(match[1], 16), parseInt(match[2], 16), parseInt(match[3], 16)];
}
const AMBIENT_ALPHA = 0.075;
const AMBIENT_MUTATION = 0.003;
/** Share of settled cells that shift one step on the ramp each frame, like a breeze over the field. */
const SCENE_MUTATION = 0.004;
const PROGRESS_EASE = 0.12;
/** Every frame is a keyframe and there is no audio track, so seeking to any frame is exact and fast. */
const SCENE_SRC = '/assets/bloom.mp4';
/** Keeps the flower in frame when the view is narrower than the video. */
const SCENE_FOCUS_X = 0.75;
const SCENE_FOCUS_Y = 0.5;
/** Up to this width a view taller than it is wide is a phone held upright: the flower stands on its foot. */
const UPRIGHT_MAX_WIDTH = 800;
/** The video itself stays a faint wash beneath the glyphs. */
const IMAGE_ALPHA_LIGHT = 0.18;
const IMAGE_ALPHA_DARK = 0.1;
const GLYPH_ALPHA = 0.88;
/**
 * The spring each pushed glyph rides: stiff enough to follow the cursor
 * closely, damped just under critical so it settles back with the faintest
 * give rather than a wobble.
 */
const SPRING_STIFFNESS = 180;
const SPRING_DAMPING = 22;
/** Below this offset and speed a glyph is back home and is let go. */
const SPRING_REST = 0.03;
/** Offsets smaller than this are drawn in place; there is nothing to see. */
const SPRING_VISIBLE = 0.15;

/** Chance that a scrambling glyph changes on each frame of a page transition. */
const DECODE_CHURN = 0.3;
/** How strongly the decoding glyphs show, at their faintest and strongest: well above the resting grid. */
const DECODE_ALPHA_MIN = 0.1;
const DECODE_ALPHA_MAX = 0.3;

/**
 * The last frame of the field the visitor just left. The page's JavaScript
 * survives a navigation within the site but not a full load, so a field that
 * finds a frame here arrived from another page: it starts from that very
 * frame and decodes it, glyph by glyph, into its own. A field leaves its
 * frame only once it has drawn on its own, so a remount in development does
 * not count as a visit.
 */
let leftFrame: { frame: HTMLCanvasElement; at: number } | null = null;
/** A frame older than this was left by a page that was not followed by another field; it is let go. */
const LEFT_FRAME_MS = 3000;

/**
 * When the visitor set off for another page: a click on a link to it, or the
 * history moving back or forward. The field starts breaking up right then,
 * while the next page loads, rather than once it has arrived.
 */
let leavingAt = 0;
const leaveListeners = new Set<() => void>();
/** The page the fields on screen belong to, to tell a move to another page from a jump within this one. */
let shownPath = '';
let watchingLeaves = false;

function beginLeaving() {
    if (leavingAt && performance.now() - leavingAt < LEFT_FRAME_MS) return;
    leavingAt = performance.now();
    for (const listener of leaveListeners) listener();
}

/** Listens, once for the whole visit, for the visitor setting off to another page of the site. */
function watchLeaves() {
    if (watchingLeaves) return;
    watchingLeaves = true;
    document.addEventListener('click', event => {
        if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        const anchor = event.target instanceof Element ? event.target.closest('a[href]') : null;
        if (!(anchor instanceof HTMLAnchorElement)) return;
        if ((anchor.target && anchor.target !== '_self') || anchor.hasAttribute('download')) return;
        const url = new URL(anchor.href, window.location.href);
        if (url.origin !== window.location.origin || url.pathname === window.location.pathname) return;
        beginLeaving();
    }, true);
    window.addEventListener('popstate', () => {
        if (window.location.pathname !== shownPath) beginLeaving();
    });
}

/** Columns that step out of the inner pages' fade together, so its edge breaks up in steps. */
const FADE_STEP_COLUMNS = 4;

/** Surfaces on top of the field: hovering them is not hovering the field. */
function coversPoint(element: Element | null, x: number, y: number) {
    if (!element) return false;
    const style = getComputedStyle(element);
    if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) < 0.05) return false;
    const rect = element.getBoundingClientRect();
    return x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
}

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

/**
 * Landing background: a faint grid of glyphs that, as the page scrolls, is
 * rebuilt from the ground up into an X-ray flower. Once the scene covers half
 * the view, the scroll also scrubs a short video of the flower blooming,
 * frame by frame. Each cell takes the
 * colour of the frame beneath it, the frame shows through as a faint wash, and the
 * cells just above the front flicker as they compile. On light paper the
 * X-ray is shown as its negative, dark lines on paper.
 */
/**
 * `bloom` is the home's field, with the flower built and scrubbed by the
 * scroll. `ambient` is the inner pages' field: only the faint grid, its
 * breeze and the cursor's push, dissolving unevenly towards the foot of the
 * view.
 */
export function AsciiField({ mode = 'bloom', className }: { mode?: 'bloom' | 'ambient'; className?: string }) {
    const fieldRef = useRef<HTMLDivElement>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);

    // A layout effect, so a page arriving from another one draws its first frame before it paints.
    useLayoutEffect(() => {
        const field = fieldRef.current;
        const canvas = canvasRef.current;
        const context = canvas?.getContext('2d');
        if (!field || !canvas || !context) return;

        const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const bloom = mode === 'bloom';
        const random = createRandom(20261216);
        const glyph = () => SCRAMBLE_GLYPHS[Math.floor(random() * SCRAMBLE_GLYPHS.length)];
        /** Stable 0..1 noise for a number and a salt. */
        const hashNoise = (value: number, salt: number) =>
            (Math.imul((value + 1) ^ Math.imul(salt, 0x9e3779b1), 0x85ebca6b) >>> 0) / 4294967296;
        /** Stable 0..1 noise per cell and seed, so the build band can hold still between scrolls. */
        const bandNoise = (cell: number, salt: number) =>
            (Math.imul((cell + 1) ^ Math.imul(bandSeed + salt, 0x9e3779b1), 0x85ebca6b) >>> 0) / 4294967296;

        const ambient = document.createElement('canvas');
        const ambientContext = ambient.getContext('2d');
        const scene = document.createElement('canvas');
        const sceneContext = scene.getContext('2d');
        const still = document.createElement('canvas');
        const stillContext = still.getContext('2d');
        const sampler = document.createElement('canvas');
        const samplerContext = sampler.getContext('2d', { willReadFrequently: true });
        if (!ambientContext || !sceneContext || !stillContext || !samplerContext) return;

        const video = document.createElement('video');
        video.muted = true;
        video.defaultMuted = true;
        video.playsInline = true;
        video.preload = 'auto';
        video.setAttribute('muted', '');
        video.setAttribute('playsinline', '');
        let videoReady = false;
        let backdrop = '#000';
        let frameDirty = false;
        let minLum = 1;
        let maxLum = 0;

        let width = 0;
        let height = 0;
        let dpr = 1;
        let cellWidth = 6.6;
        let columns = 0;
        let rows = 0;
        let ink = '#232323';
        let paper = '#f2eee6';
        let darkPaper = false;
        let paperRgb: [number, number, number] = [242, 238, 230];
        let targetProgress = 0;
        let progress = 0;
        let frame = 0;
        let lastFrame = 0;
        let disposed = false;
        let offsets: Float32Array = new Float32Array(0);
        let tones: Float32Array = new Float32Array(0);
        let colors: string[] = [];
        /** Advances only while the page scrolls; when it stops, the compiling glyphs freeze in place. */
        let bandSeed = 0;
        let lastScroll = -Infinity;
        /** What each scene cell currently shows, so a new video frame only repaints the cells that changed. */
        let shownGlyphs: string[] = [];
        /** How strongly each faint grid cell shows: 1 on the home, fading towards the foot of the view elsewhere. */
        let ambientFade: Float32Array = new Float32Array(0);
        let shownColors: string[] = [];
        let fronts: Float32Array = new Float32Array(0);
        /** Offset and velocity per cell, and the cells currently moving, so the spring runs without scanning the grid. */
        let offsetX: Float32Array = new Float32Array(0);
        let offsetY: Float32Array = new Float32Array(0);
        let velocityX: Float32Array = new Float32Array(0);
        let velocityY: Float32Array = new Float32Array(0);
        let moving = new Set<number>();
        /** Whether any glyph is still on its way, so a resting cursor lets the field drop back to its usual rate. */
        let springBusy = false;
        /*
         * The page transition. Each cell shows the frame the field had when
         * the visitor set off, then a scrambling glyph, then the new field (its
         * `decodePhase`, 0 to 2). It starts to scramble at its own moment after
         * `encodeAt`, the click, and settles at its own moment after
         * `arrivalAt`, when the new page is on screen; on the page being left
         * that is never. The old frame and the scrambling glyphs live on their
         * own layers, and a mask hides the field under every unsettled cell.
         */
        const arrival = leftFrame;
        const arrivalLeavingAt = leavingAt;
        const arrivedFrom = !reducedMotion && arrival && performance.now() - arrival.at < LEFT_FRAME_MS
            ? arrival.frame
            : null;
        leftFrame = null;
        let decodeFrom = arrivedFrom;
        let decoding = arrivedFrom !== null;
        let encodeAt = decoding && leavingAt && performance.now() - leavingAt < LEFT_FRAME_MS ? leavingAt : 0;
        let arrivalAt = 0;
        leavingAt = 0;
        let decodePhase: Uint8Array = new Uint8Array(0);
        let decodeStarts: Float32Array = new Float32Array(0);
        let decodeSettles: Float32Array = new Float32Array(0);
        let decodeSettled = 0;
        let oldLayer: HTMLCanvasElement | null = null;
        let decodeLayer: HTMLCanvasElement | null = null;
        let decodeMask: HTMLCanvasElement | null = null;
        /** Frames drawn by the animation loop, rather than at once on arrival. */
        let framesDrawn = 0;
        let pointer: { x: number; y: number; target: Element | null } | null = null;
        /** Whether the pointer sits over the open field; checked again only when it or the page moves. */
        let pointerOnField = false;
        let pointerDirty = false;
        let lastStep = 0;

        function readColors() {
            const style = getComputedStyle(field!);
            ink = style.getPropertyValue('--ink').trim() || ink;
            paper = style.getPropertyValue('--paper').trim() || paper;
            darkPaper = document.documentElement.dataset.theme === 'dark';
            paperRgb = parseColor(paper) ?? paperRgb;
        }

        function prepareContext(target: CanvasRenderingContext2D) {
            target.setTransform(dpr, 0, 0, dpr, 0, 0);
            target.font = FONT;
            target.textBaseline = 'top';
        }

        function paintAmbientCell(column: number, row: number) {
            const x = column * cellWidth;
            const y = row * LINE_HEIGHT;
            const character = glyph();
            const fade = ambientFade[row * columns + column] ?? 1;
            ambientContext!.clearRect(x, y, cellWidth, LINE_HEIGHT);
            if (fade <= 0) return;
            ambientContext!.globalAlpha = AMBIENT_ALPHA * fade;
            ambientContext!.fillText(character, x, y + 1);
        }

        function buildAmbient() {
            ambient.width = canvas!.width;
            ambient.height = canvas!.height;
            prepareContext(ambientContext!);
            ambientContext!.globalAlpha = AMBIENT_ALPHA;
            ambientContext!.fillStyle = ink;
            const cells = columns * rows;
            ambientFade = new Float32Array(cells).fill(1);
            if (!bloom) {
                for (let row = 0; row < rows; row += 1) {
                    const depth = (row + 0.5) * LINE_HEIGHT / height;
                    for (let column = 0; column < columns; column += 1) {
                        const cell = row * columns + column;
                        ambientFade[cell] = fadeFor(depth, hashNoise(cell, 17), hashNoise(Math.floor(column / FADE_STEP_COLUMNS), 31));
                    }
                }
            }
            offsetX = new Float32Array(cells);
            offsetY = new Float32Array(cells);
            velocityX = new Float32Array(cells);
            velocityY = new Float32Array(cells);
            moving = new Set();
            for (let row = 0; row < rows; row += 1) {
                for (let column = 0; column < columns; column += 1) paintAmbientCell(column, row);
            }
        }

        function paintSceneCell(cell: number, step: number) {
            const column = cell % columns;
            const row = Math.floor(cell / columns);
            const x = column * cellWidth;
            const y = row * LINE_HEIGHT;
            const character = glyphForTone(tones[cell] + step / (MEADOW_RAMP.length - 1));
            if (character === shownGlyphs[cell] && colors[cell] === shownColors[cell]) return;
            shownGlyphs[cell] = character;
            shownColors[cell] = colors[cell];
            sceneContext!.clearRect(x, y, cellWidth, LINE_HEIGHT);
            if (character === ' ') return;
            sceneContext!.fillStyle = colors[cell];
            sceneContext!.fillText(character, x, y + 1);
        }

        /** Copies the current video frame, cropped to the view; on light paper as a warm negative. */
        function captureStill() {
            if (still.width !== canvas!.width || still.height !== canvas!.height) {
                still.width = canvas!.width;
                still.height = canvas!.height;
            }
            const upright = width <= UPRIGHT_MAX_WIDTH && height > width;
            const { crop, dx, dy, dw, dh } = sceneLayout(video.videoWidth, video.videoHeight, width, height, upright, SCENE_FOCUS_X, SCENE_FOCUS_Y);
            stillContext!.globalCompositeOperation = 'source-over';
            // Where the scene does not reach, the video's own backdrop carries on, so the band has no edge.
            if (upright) {
                stillContext!.fillStyle = backdrop;
                stillContext!.fillRect(0, 0, still.width, still.height);
            }
            stillContext!.drawImage(video, crop.sx, crop.sy, crop.sw, crop.sh, dx * dpr, dy * dpr, dw * dpr, dh * dpr);
            if (!darkPaper) {
                stillContext!.globalCompositeOperation = 'difference';
                stillContext!.fillStyle = '#ffffff';
                stillContext!.fillRect(0, 0, still.width, still.height);
                stillContext!.globalCompositeOperation = 'multiply';
                stillContext!.fillStyle = paper;
                stillContext!.fillRect(0, 0, still.width, still.height);
                stillContext!.globalCompositeOperation = 'source-over';
            }
        }

        /** Samples the current frame once per cell and draws every settled glyph into an offscreen layer. */
        function buildScene() {
            const cells = columns * rows;
            // A full repaint only when the layer itself changes size or theme; video frames repaint what differs.
            if (scene.width !== canvas!.width || scene.height !== canvas!.height || shownGlyphs.length !== cells) {
                scene.width = canvas!.width;
                scene.height = canvas!.height;
                prepareContext(sceneContext!);
                shownGlyphs = new Array<string>(cells).fill('');
                shownColors = new Array<string>(cells).fill('');
            }
            if (!videoReady || columns === 0 || rows === 0) return;

            captureStill();
            sampler.width = columns;
            sampler.height = rows;
            samplerContext!.drawImage(still, 0, 0, columns, rows);
            const { data } = samplerContext!.getImageData(0, 0, columns, rows);

            // The tonal range only widens as the flower opens, so glyphs do not pump from frame to frame.
            const lums = new Float32Array(columns * rows);
            for (let cell = 0; cell < lums.length; cell += 1) {
                const lum = luminance(data[cell * 4], data[cell * 4 + 1], data[cell * 4 + 2]);
                lums[cell] = lum;
                minLum = Math.min(minLum, lum);
                maxLum = Math.max(maxLum, lum);
            }

            if (tones.length !== lums.length) tones = new Float32Array(lums.length);
            if (colors.length !== lums.length) colors = new Array<string>(lums.length);
            for (let cell = 0; cell < lums.length; cell += 1) {
                tones[cell] = toneFor(lums[cell], minLum, maxLum, darkPaper);
                colors[cell] = inkColor(data[cell * 4], data[cell * 4 + 1], data[cell * 4 + 2], darkPaper, paperRgb);
                paintSceneCell(cell, 0);
            }
        }

        function resize() {
            const rect = field!.getBoundingClientRect();
            width = Math.max(1, Math.round(rect.width));
            height = Math.max(1, Math.round(rect.height));
            dpr = Math.min(window.devicePixelRatio || 1, 2);
            canvas!.width = Math.round(width * dpr);
            canvas!.height = Math.round(height * dpr);
            prepareContext(context!);
            cellWidth = context!.measureText('M').width || cellWidth;
            columns = Math.ceil(width / cellWidth);
            rows = Math.ceil(height / LINE_HEIGHT);
            offsets = frontOffsets(columns);
            minLum = 1;
            maxLum = 0;
            readColors();
            buildAmbient();
            buildScene();
            if (decoding) startDecode();
            requestFrame();
        }

        function readProgress() {
            pointerDirty = true;
            const growth = bloom ? document.getElementById('growth') : null;
            if (!growth) return;
            const rect = growth.getBoundingClientRect();
            targetProgress = clamp01(-rect.top / Math.max(rect.height - window.innerHeight, 1));
            lastScroll = performance.now();
            if (reducedMotion) progress = targetProgress;
            requestFrame();
        }

        /** Scrubs the video to the frame that matches the scroll; the scene is rebuilt once it lands. */
        function syncVideo() {
            if (!videoReady || video.seeking || !Number.isFinite(video.duration)) return;
            const end = Math.max(video.duration - 1 / 30, 0);
            const time = videoTimeFor(progress, 0, end);
            if (Math.abs(video.currentTime - time) > 1 / 60) video.currentTime = time;
        }

        function render() {
            // The scroll easing keeps its pace when the field draws faster.
            const pace = fastFrames() ? PUSH_FRAME_MS / FRAME_MS : 1;
            const ease = 1 - (1 - PROGRESS_EASE) ** pace;
            progress += (targetProgress - progress) * (reducedMotion ? 1 : ease);
            if (Math.abs(targetProgress - progress) < 0.0005) progress = targetProgress;

            syncVideo();
            if (frameDirty) {
                frameDirty = false;
                buildScene();
            }

            if (!reducedMotion) {
                // At the faster rate under the cursor the field still breathes at its usual pace.
                const ambientMutations = Math.ceil(columns * rows * AMBIENT_MUTATION * pace);
                for (let count = 0; count < ambientMutations; count += 1) {
                    paintAmbientCell(Math.floor(random() * columns), Math.floor(random() * rows));
                }
                if (videoReady && tones.length) {
                    const sceneMutations = Math.ceil(tones.length * SCENE_MUTATION * pace);
                    for (let count = 0; count < sceneMutations; count += 1) {
                        paintSceneCell(Math.floor(random() * tones.length), Math.floor(random() * 3) - 1);
                    }
                }
            }

            // Each column is split at its own front: settled scene below, ambient grid above.
            if (fronts.length !== columns) fronts = new Float32Array(columns);
            const settled = new Path2D();
            const unsettled = new Path2D();
            let anySettled = false;
            for (let column = 0; column < columns; column += 1) {
                const reach = videoReady ? revealedRows(rows, progress, offsets[column]) : -BUILD_BAND;
                fronts[column] = reach;
                const settledTop = Math.min(height, Math.max(0, height - Math.max(0, Math.floor(reach)) * LINE_HEIGHT));
                const x = column * cellWidth;
                if (settledTop < height) {
                    settled.rect(x, settledTop, cellWidth, height - settledTop);
                    anySettled = true;
                }
                if (settledTop > 0) unsettled.rect(x, 0, cellWidth, settledTop);
            }

            stepPush();
            // Glyphs that have moved aside leave their cell empty; they are drawn again at their offset below.
            const lifted = liftedCells();

            context!.setTransform(1, 0, 0, 1, 0, 0);
            context!.clearRect(0, 0, canvas!.width, canvas!.height);
            prepareContext(context!);

            context!.save();
            context!.clip(unsettled);
            if (lifted) context!.clip(lifted, 'evenodd');
            context!.setTransform(1, 0, 0, 1, 0, 0);
            context!.drawImage(ambient, 0, 0);
            context!.restore();

            if (anySettled) {
                context!.save();
                context!.clip(settled);
                context!.setTransform(1, 0, 0, 1, 0, 0);
                context!.globalAlpha = darkPaper ? IMAGE_ALPHA_DARK : IMAGE_ALPHA_LIGHT;
                context!.drawImage(still, 0, 0);
                if (lifted) {
                    prepareContext(context!);
                    context!.clip(lifted, 'evenodd');
                    context!.setTransform(1, 0, 0, 1, 0, 0);
                }
                context!.globalAlpha = GLYPH_ALPHA;
                context!.drawImage(scene, 0, 0);
                context!.restore();
                prepareContext(context!);
            }

            // The build front: glyphs compile in the colour they are about to settle into, but only
            // while the page moves; a still page keeps the band frozen.
            // The band compiles only while the page is being scrolled and freezes the moment it stops.
            if (!reducedMotion && performance.now() - lastScroll < BAND_IDLE_MS) bandSeed += 1;
            if (videoReady && colors.length) {
                for (let column = 0; column < columns; column += 1) {
                    const base = Math.max(0, Math.floor(fronts[column]));
                    for (let step = 0; step < BUILD_BAND; step += 1) {
                        const fromBottom = base + step;
                        if (fromBottom >= rows || fromBottom >= fronts[column] + BUILD_BAND) break;
                        const row = rows - 1 - fromBottom;
                        const cell = row * columns + column;
                        // Fewer glyphs and fainter ones the further they sit above the front.
                        const fade = 1 - step / BUILD_BAND;
                        if (bandNoise(cell, 0) > 0.35 + 0.6 * fade) continue;
                        context!.globalAlpha = GLYPH_ALPHA * (0.25 + 0.75 * fade);
                        context!.fillStyle = colors[cell];
                        const character = reducedMotion
                            ? glyphForTone(tones[cell])
                            : SCRAMBLE_GLYPHS[Math.floor(bandNoise(cell, 7919) * SCRAMBLE_GLYPHS.length)];
                        context!.fillText(character, column * cellWidth, row * LINE_HEIGHT + 1);
                    }
                }
            }
            drawPushed();
            drawDecode();
            context!.globalAlpha = 1;
        }

        /** The field draws at full rate while glyphs move aside or the page decodes. */
        function fastFrames() {
            return springBusy || decoding;
        }

        /** Lays the old page's frame over the view, with each glyph's moments to scramble and to settle. */
        function startDecode() {
            const cells = columns * rows;
            oldLayer ??= document.createElement('canvas');
            decodeLayer ??= document.createElement('canvas');
            decodeMask ??= document.createElement('canvas');
            const old = oldLayer.getContext('2d');
            const layer = decodeLayer.getContext('2d');
            const mask = decodeMask.getContext('2d');
            if (!old || !layer || !mask || !decodeFrom || cells === 0) {
                decoding = false;
                return;
            }
            for (const target of [oldLayer, decodeLayer, decodeMask]) {
                target.width = canvas!.width;
                target.height = canvas!.height;
            }
            old.drawImage(decodeFrom, 0, 0, oldLayer.width, oldLayer.height);
            prepareContext(old);
            prepareContext(layer);
            layer.fillStyle = ink;
            prepareContext(mask);
            mask.fillStyle = '#000';
            mask.fillRect(0, 0, width, height);

            decodePhase = new Uint8Array(cells);
            decodeStarts = new Float32Array(cells);
            decodeSettles = new Float32Array(cells);
            for (let cell = 0; cell < cells; cell += 1) {
                const depth = (Math.floor(cell / columns) + 0.5) * LINE_HEIGHT / height;
                const times = decodeTimesFor(depth, random());
                decodeStarts[cell] = times.start;
                decodeSettles[cell] = times.settle;
            }
            decodeSettled = 0;
        }

        function paintDecodeCell(layer: CanvasRenderingContext2D, cell: number) {
            const x = (cell % columns) * cellWidth;
            const y = Math.floor(cell / columns) * LINE_HEIGHT;
            layer.clearRect(x, y, cellWidth, LINE_HEIGHT);
            layer.globalAlpha = DECODE_ALPHA_MIN + (DECODE_ALPHA_MAX - DECODE_ALPHA_MIN) * random();
            layer.fillText(glyph(), x, y + 1);
        }

        /**
         * The page transition: the old page's field breaks up glyph by glyph
         * into hard scrambling, as if the view were being decoded, and each
         * glyph then settles into the field of the new page.
         */
        function drawDecode() {
            if (!decoding || !oldLayer || !decodeLayer || !decodeMask) return;
            const old = oldLayer.getContext('2d')!;
            const layer = decodeLayer.getContext('2d')!;
            const mask = decodeMask.getContext('2d')!;
            const now = performance.now();
            if (!encodeAt) encodeAt = now;
            if (!arrivalAt) arrivalAt = now;
            // Still on the page being left and no other page came: the field decodes back into itself.
            if (arrivalAt === Infinity && now - encodeAt > LEFT_FRAME_MS) arrivalAt = now;

            for (let cell = 0; cell < decodePhase.length; cell += 1) {
                const phase = decodePhase[cell];
                if (phase === 2) continue;
                const x = (cell % columns) * cellWidth;
                const y = Math.floor(cell / columns) * LINE_HEIGHT;
                const startAt = encodeAt + decodeStarts[cell] * ENCODE_MS;
                if (phase === 0) {
                    if (now < startAt) continue;
                    old.clearRect(x, y, cellWidth, LINE_HEIGHT);
                    decodePhase[cell] = 1;
                    paintDecodeCell(layer, cell);
                } else if (now >= Math.max(arrivalAt + decodeSettles[cell] * SETTLE_MS, startAt + MIN_SCRAMBLE_MS)) {
                    layer.clearRect(x, y, cellWidth, LINE_HEIGHT);
                    mask.clearRect(x, y, cellWidth, LINE_HEIGHT);
                    decodePhase[cell] = 2;
                    decodeSettled += 1;
                } else if (random() < DECODE_CHURN) {
                    paintDecodeCell(layer, cell);
                }
            }
            if (decodeSettled >= decodePhase.length) {
                decoding = false;
                decodeFrom = null;
                oldLayer = null;
                decodeLayer = null;
                decodeMask = null;
                return;
            }

            context!.save();
            context!.setTransform(1, 0, 0, 1, 0, 0);
            context!.globalAlpha = 1;
            context!.globalCompositeOperation = 'destination-out';
            context!.drawImage(decodeMask, 0, 0);
            context!.globalCompositeOperation = 'source-over';
            context!.drawImage(oldLayer, 0, 0);
            context!.drawImage(decodeLayer, 0, 0);
            context!.restore();
        }

        /** Whether the pointer is over the open field rather than a card, a control or the text. */
        function overField(x: number, y: number, target: Element | null) {
            if (target?.closest('a, button, input, textarea, select, label, summary, [role="button"], nav, dialog, #work, [data-field-cover]')) {
                return false;
            }
            if (!bloom) return true;
            const panel = document.querySelector(`.${CSS.escape(styles.panel)}`);
            const panelPainted = panel && getComputedStyle(panel).backgroundColor !== 'rgba(0, 0, 0, 0)';
            if (panelPainted && coversPoint(panel, x, y)) return false;
            const surfaces = document.querySelectorAll(
                `.${CSS.escape(styles.sidebarBottom)}, .${CSS.escape(styles.processStage)}`,
            );
            for (const surface of surfaces) if (coversPoint(surface, x, y)) return false;
            return true;
        }

        /**
         * Glyphs near the cursor move aside, away from it: the closest the
         * furthest, those at the edge of its reach barely at all. Each rides
         * its own spring, so as the cursor moves on the glyphs it leaves
         * glide back home while the new ones give way.
         */
        function stepPush() {
            const now = performance.now();
            const elapsed = lastStep ? Math.min(1 / 30, (now - lastStep) / 1000) : 1 / 60;
            lastStep = now;
            if (reducedMotion || columns === 0) return;

            if (pointerDirty) {
                pointerDirty = false;
                pointerOnField = pointer !== null && overField(pointer.x, pointer.y, pointer.target);
            }

            let x = 0;
            let y = 0;
            if (pointer && pointerOnField) {
                const rect = field!.getBoundingClientRect();
                x = pointer.x - rect.left;
                y = pointer.y - rect.top;
                const firstRow = Math.max(0, Math.floor((y - PUSH_RADIUS) / LINE_HEIGHT));
                const lastRow = Math.min(rows - 1, Math.ceil((y + PUSH_RADIUS) / LINE_HEIGHT));
                const firstColumn = Math.max(0, Math.floor((x - PUSH_RADIUS) / cellWidth));
                const lastColumn = Math.min(columns - 1, Math.ceil((x + PUSH_RADIUS) / cellWidth));
                for (let row = firstRow; row <= lastRow; row += 1) {
                    for (let column = firstColumn; column <= lastColumn; column += 1) moving.add(row * columns + column);
                }
            }

            const reach = pointer && pointerOnField;
            springBusy = false;
            for (const cell of moving) {
                let targetX = 0;
                let targetY = 0;
                if (reach) {
                    const dx = (cell % columns) * cellWidth + cellWidth / 2 - x;
                    const dy = Math.floor(cell / columns) * LINE_HEIGHT + LINE_HEIGHT / 2 - y;
                    const distance = Math.hypot(dx, dy);
                    const push = pushFor(distance);
                    if (push > 0) {
                        targetX = (dx / distance) * push;
                        targetY = (dy / distance) * push;
                    }
                }
                velocityX[cell] += (SPRING_STIFFNESS * (targetX - offsetX[cell]) - SPRING_DAMPING * velocityX[cell]) * elapsed;
                velocityY[cell] += (SPRING_STIFFNESS * (targetY - offsetY[cell]) - SPRING_DAMPING * velocityY[cell]) * elapsed;
                offsetX[cell] += velocityX[cell] * elapsed;
                offsetY[cell] += velocityY[cell] * elapsed;

                const resting = targetX === 0 && targetY === 0
                    && Math.abs(offsetX[cell]) < SPRING_REST && Math.abs(offsetY[cell]) < SPRING_REST
                    && Math.abs(velocityX[cell]) < SPRING_REST && Math.abs(velocityY[cell]) < SPRING_REST;
                if (resting) {
                    offsetX[cell] = 0;
                    offsetY[cell] = 0;
                    velocityX[cell] = 0;
                    velocityY[cell] = 0;
                    moving.delete(cell);
                } else if (
                    Math.abs(targetX - offsetX[cell]) > SPRING_REST || Math.abs(targetY - offsetY[cell]) > SPRING_REST
                    || Math.abs(velocityX[cell]) > SPRING_REST || Math.abs(velocityY[cell]) > SPRING_REST
                ) {
                    springBusy = true;
                }
            }
        }

        function shifted(cell: number) {
            return Math.abs(offsetX[cell]) >= SPRING_VISIBLE || Math.abs(offsetY[cell]) >= SPRING_VISIBLE;
        }

        /** The whole view with a hole at every visibly moved cell, to clip the glyph layers with. */
        function liftedCells() {
            let path: Path2D | null = null;
            for (const cell of moving) {
                if (!shifted(cell)) continue;
                if (!path) {
                    path = new Path2D();
                    path.rect(0, 0, width, height);
                }
                path.rect((cell % columns) * cellWidth, Math.floor(cell / columns) * LINE_HEIGHT, cellWidth, LINE_HEIGHT);
            }
            return path;
        }

        /** Draws each moved glyph at its offset, copied straight from the layer it lives on. */
        function drawPushed() {
            if (!moving.size) return;
            context!.setTransform(1, 0, 0, 1, 0, 0);
            const cellW = cellWidth * dpr;
            const cellH = LINE_HEIGHT * dpr;
            for (const cell of moving) {
                if (!shifted(cell)) continue;
                const column = cell % columns;
                const row = Math.floor(cell / columns);
                const onScene = videoReady && tones.length > 0 && rows - 1 - row < Math.floor(fronts[column] ?? 0);
                const sx = column * cellW;
                const sy = row * cellH;
                context!.globalAlpha = onScene ? GLYPH_ALPHA : 1;
                context!.drawImage(
                    onScene ? scene : ambient,
                    sx, sy, cellW, cellH,
                    sx + offsetX[cell] * dpr, sy + offsetY[cell] * dpr, cellW, cellH,
                );
            }
            prepareContext(context!);
        }

        function handlePointerMove(event: PointerEvent) {
            if (reducedMotion || event.pointerType !== 'mouse') return;
            pointer = {
                x: event.clientX,
                y: event.clientY,
                target: event.target instanceof Element ? event.target : null,
            };
            pointerDirty = true;
            requestFrame();
        }

        function handlePointerLeave() {
            pointer = null;
            pointerOnField = false;
            requestFrame();
        }

        function tick(now: number) {
            frame = 0;
            if (disposed || document.hidden) return;
            const interval = fastFrames() ? PUSH_FRAME_MS : FRAME_MS;
            if (now - lastFrame >= interval - 1) {
                lastFrame = now;
                render();
                framesDrawn += 1;
            }
            if (!reducedMotion) frame = window.requestAnimationFrame(tick);
        }

        function requestFrame() {
            if (frame || disposed) return;
            if (reducedMotion) {
                frame = window.requestAnimationFrame(() => {
                    frame = 0;
                    render();
                });
                return;
            }
            frame = window.requestAnimationFrame(tick);
        }

        function handleVisibility() {
            if (!document.hidden) requestFrame();
        }

        const themeObserver = new MutationObserver(() => {
            minLum = 1;
            maxLum = 0;
            shownGlyphs = [];
            readColors();
            buildAmbient();
            buildScene();
            requestFrame();
        });
        themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'class'] });

        /** The colour of the video's empty backdrop, read from its top corner. */
        function readBackdrop() {
            sampler.width = 1;
            sampler.height = 1;
            samplerContext!.drawImage(video, 0, 0, 16, 16, 0, 0, 1, 1);
            const [red, green, blue] = samplerContext!.getImageData(0, 0, 1, 1).data;
            backdrop = `rgb(${red},${green},${blue})`;
        }

        function handleVideoReady() {
            if (disposed || videoReady) return;
            readBackdrop();
            videoReady = true;
            frameDirty = true;
            requestFrame();
        }

        function handleSeeked() {
            if (disposed) return;
            frameDirty = true;
            requestFrame();
        }

        // Mobile Safari only decodes frames once the video has played; a muted play and pause primes it.
        function handleMetadata() {
            video.play().then(() => video.pause()).catch(() => undefined);
        }

        if (bloom) {
            video.addEventListener('loadedmetadata', handleMetadata, { once: true });
            video.addEventListener('loadeddata', handleVideoReady);
            video.addEventListener('seeked', handleSeeked);
            video.src = SCENE_SRC;
            video.load();
        }

        resize();
        readProgress();
        progress = targetProgress;
        // Arriving from another page, the first frame is drawn before the page paints, so the old field never blinks out.
        if (decoding) render();

        /** The visitor set off for another page: the field breaks up now, while it loads. */
        function handleLeave() {
            if (reducedMotion || disposed) return;
            arrivalAt = Infinity;
            encodeAt = leavingAt;
            if (decoding) return;
            const frame = document.createElement('canvas');
            frame.width = canvas!.width;
            frame.height = canvas!.height;
            frame.getContext('2d')?.drawImage(canvas!, 0, 0);
            decodeFrom = frame;
            decoding = true;
            startDecode();
            requestFrame();
        }

        shownPath = window.location.pathname;
        watchLeaves();
        leaveListeners.add(handleLeave);
        window.addEventListener('resize', resize, { passive: true });
        // Elsewhere the scroll only moves what covers the field, so the cursor's place on it is checked again.
        window.addEventListener('scroll', readProgress, { passive: true });
        window.addEventListener('pointermove', handlePointerMove, { passive: true });
        document.documentElement.addEventListener('pointerleave', handlePointerLeave);
        document.addEventListener('visibilitychange', handleVisibility);

        return () => {
            disposed = true;
            leaveListeners.delete(handleLeave);
            // A field remounted before it ever drew (as in development) hands its arrival back to the next one.
            if (framesDrawn === 0 && arrival) {
                leftFrame = arrival;
                leavingAt = arrivalLeavingAt;
            }
            // Leave this frame for the next page's field to decode from.
            if (framesDrawn > 0 && canvas.width > 0 && canvas.height > 0) {
                const kept = document.createElement('canvas');
                kept.width = canvas.width;
                kept.height = canvas.height;
                kept.getContext('2d')?.drawImage(canvas, 0, 0);
                leftFrame = { frame: kept, at: performance.now() };
            }
            video.removeEventListener('loadedmetadata', handleMetadata);
            video.removeEventListener('loadeddata', handleVideoReady);
            video.removeEventListener('seeked', handleSeeked);
            video.removeAttribute('src');
            video.load();
            if (frame) window.cancelAnimationFrame(frame);
            themeObserver.disconnect();
            window.removeEventListener('resize', resize);
            window.removeEventListener('scroll', readProgress);
            window.removeEventListener('pointermove', handlePointerMove);
            document.documentElement.removeEventListener('pointerleave', handlePointerLeave);
            document.removeEventListener('visibilitychange', handleVisibility);
        };
    }, [mode]);

    return (
        <div ref={fieldRef} className={className ? `${styles.field} ${className}` : styles.field}>
            <canvas ref={canvasRef} className={styles.asciiCanvas} aria-hidden="true" />
        </div>
    );
}
