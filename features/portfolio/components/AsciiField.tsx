'use client';

import { useEffect, useRef } from 'react';
import { SCRAMBLE_GLYPHS, createRandom } from '../lib/ascii-field';
import {
    BUILD_BAND,
    MEADOW_RAMP,
    coverCrop,
    frontOffsets,
    glyphForTone,
    inkColor,
    luminance,
    revealedRows,
    HALO_RADIUS,
    haloFalloff,
    toneFor,
    videoTimeFor,
} from '../lib/ascii-meadow';
import styles from './portfolio.module.css';

const FONT_SIZE = 9;
const LINE_HEIGHT = 11;
const FONT = `500 ${FONT_SIZE}px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace`;
const FRAME_MS = 1000 / 30;
/** While the cursor halo glows the field draws at full rate so it follows the pointer smoothly. */
const HALO_FRAME_MS = 1000 / 60;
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
/** The video itself stays a faint wash beneath the glyphs. */
const IMAGE_ALPHA_LIGHT = 0.18;
const IMAGE_ALPHA_DARK = 0.1;
const GLYPH_ALPHA = 0.88;
/** How strongly the halo lights a glyph at its core, on the faint grid and on the flower. */
const HALO_AMBIENT = 0.42;
const HALO_SCENE = 0.38;
/** Seconds for the glow a glyph keeps after the cursor leaves it to fall to about a third. */
const HALO_FADE = 0.42;
/** Below this a glyph's glow is let go. */
const HALO_FLOOR = 0.02;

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
export function AsciiField() {
    const fieldRef = useRef<HTMLDivElement>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);

    useEffect(() => {
        const field = fieldRef.current;
        const canvas = canvasRef.current;
        const context = canvas?.getContext('2d');
        if (!field || !canvas || !context) return;

        const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const random = createRandom(20261216);
        const glyph = () => SCRAMBLE_GLYPHS[Math.floor(random() * SCRAMBLE_GLYPHS.length)];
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
        let shownColors: string[] = [];
        let fronts: Float32Array = new Float32Array(0);
        /** The glyph each faint grid cell shows, so the halo can brighten that same glyph. */
        let ambientGlyphs: string[] = [];
        /** Glow per cell, and the cells currently glowing, so the trail fades without scanning the grid. */
        let glow: Float32Array = new Float32Array(0);
        let glowing = new Set<number>();
        let pointer: { x: number; y: number; target: Element | null } | null = null;
        /** The halo only lights while the cursor moves; a resting cursor lets it fade. */
        let pointerMoved = false;
        let lastGlow = 0;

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
            ambientGlyphs[row * columns + column] = character;
            ambientContext!.clearRect(x, y, cellWidth, LINE_HEIGHT);
            ambientContext!.fillText(character, x, y + 1);
        }

        function buildAmbient() {
            ambient.width = canvas!.width;
            ambient.height = canvas!.height;
            prepareContext(ambientContext!);
            ambientContext!.globalAlpha = AMBIENT_ALPHA;
            ambientContext!.fillStyle = ink;
            ambientGlyphs = new Array<string>(columns * rows);
            glow = new Float32Array(columns * rows);
            glowing = new Set();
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
            const crop = coverCrop(video.videoWidth, video.videoHeight, width, height, SCENE_FOCUS_X, SCENE_FOCUS_Y);
            stillContext!.globalCompositeOperation = 'source-over';
            stillContext!.drawImage(video, crop.sx, crop.sy, crop.sw, crop.sh, 0, 0, still.width, still.height);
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
            requestFrame();
        }

        function readProgress() {
            const growth = document.getElementById('growth');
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
            // The scroll easing keeps its pace when the field draws faster under the halo.
            const pace = haloActive() ? HALO_FRAME_MS / FRAME_MS : 1;
            const ease = 1 - (1 - PROGRESS_EASE) ** pace;
            progress += (targetProgress - progress) * (reducedMotion ? 1 : ease);
            if (Math.abs(targetProgress - progress) < 0.0005) progress = targetProgress;

            syncVideo();
            if (frameDirty) {
                frameDirty = false;
                buildScene();
            }

            if (!reducedMotion) {
                // At the faster halo rate the field still breathes at its usual pace.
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

            context!.setTransform(1, 0, 0, 1, 0, 0);
            context!.clearRect(0, 0, canvas!.width, canvas!.height);
            prepareContext(context!);

            context!.save();
            context!.clip(unsettled);
            context!.setTransform(1, 0, 0, 1, 0, 0);
            context!.drawImage(ambient, 0, 0);
            context!.restore();

            if (anySettled) {
                context!.save();
                context!.clip(settled);
                context!.setTransform(1, 0, 0, 1, 0, 0);
                context!.globalAlpha = darkPaper ? IMAGE_ALPHA_DARK : IMAGE_ALPHA_LIGHT;
                context!.drawImage(still, 0, 0);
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
            drawHalo();
            context!.globalAlpha = 1;
        }

        function haloActive() {
            return glowing.size > 0;
        }

        /** Whether the pointer is over the open field rather than a card, a control or the text. */
        function overField(x: number, y: number, target: Element | null) {
            if (target?.closest('a, button, input, textarea, select, label, summary, [role="button"], nav, dialog, #work')) {
                return false;
            }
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
         * A soft halo under the cursor: the glyph it touches glows most, its
         * neighbours less with distance, and the glow lingers briefly behind it
         * as a fading trail. Each glyph is drawn again over itself in ink, so it
         * brightens on dark paper and deepens on light paper.
         */
        function drawHalo() {
            const now = performance.now();
            const elapsed = lastGlow ? Math.min(0.1, (now - lastGlow) / 1000) : 0;
            lastGlow = now;
            const keep = Math.exp(-elapsed / HALO_FADE);
            for (const cell of glowing) {
                glow[cell] *= keep;
                if (glow[cell] < HALO_FLOOR) {
                    glow[cell] = 0;
                    glowing.delete(cell);
                }
            }

            if (pointer && pointerMoved && overField(pointer.x, pointer.y, pointer.target)) {
                pointerMoved = false;
                const rect = field!.getBoundingClientRect();
                const x = pointer.x - rect.left;
                const y = pointer.y - rect.top;
                const firstRow = Math.max(0, Math.floor((y - HALO_RADIUS) / LINE_HEIGHT));
                const lastRow = Math.min(rows - 1, Math.ceil((y + HALO_RADIUS) / LINE_HEIGHT));
                const firstColumn = Math.max(0, Math.floor((x - HALO_RADIUS) / cellWidth));
                const lastColumn = Math.min(columns - 1, Math.ceil((x + HALO_RADIUS) / cellWidth));
                for (let row = firstRow; row <= lastRow; row += 1) {
                    const dy = row * LINE_HEIGHT + LINE_HEIGHT / 2 - y;
                    for (let column = firstColumn; column <= lastColumn; column += 1) {
                        const dx = column * cellWidth + cellWidth / 2 - x;
                        const light = haloFalloff(Math.hypot(dx, dy));
                        if (light <= 0) continue;
                        const cell = row * columns + column;
                        if (light > glow[cell]) {
                            glow[cell] = light;
                            glowing.add(cell);
                        }
                    }
                }
            }
            if (!glowing.size) return;

            context!.fillStyle = ink;
            for (const cell of glowing) {
                const column = cell % columns;
                const row = Math.floor(cell / columns);
                const settled = videoReady && tones.length > 0 && rows - 1 - row < Math.floor(fronts[column] ?? 0);
                const character = settled ? shownGlyphs[cell] : ambientGlyphs[cell];
                if (!character || character === ' ') continue;
                context!.globalAlpha = glow[cell] * (settled ? HALO_SCENE : HALO_AMBIENT);
                context!.fillText(character, column * cellWidth, row * LINE_HEIGHT + 1);
            }
        }

        function handlePointerMove(event: PointerEvent) {
            if (reducedMotion || event.pointerType !== 'mouse') return;
            pointer = {
                x: event.clientX,
                y: event.clientY,
                target: event.target instanceof Element ? event.target : null,
            };
            pointerMoved = true;
            requestFrame();
        }

        function handlePointerLeave() {
            pointer = null;
        }

        function tick(now: number) {
            frame = 0;
            if (disposed || document.hidden) return;
            const interval = haloActive() ? HALO_FRAME_MS : FRAME_MS;
            if (now - lastFrame >= interval - 1) {
                lastFrame = now;
                render();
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

        function handleVideoReady() {
            if (disposed || videoReady) return;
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

        video.addEventListener('loadedmetadata', handleMetadata, { once: true });
        video.addEventListener('loadeddata', handleVideoReady);
        video.addEventListener('seeked', handleSeeked);
        video.src = SCENE_SRC;
        video.load();

        resize();
        readProgress();
        progress = targetProgress;
        window.addEventListener('resize', resize, { passive: true });
        window.addEventListener('scroll', readProgress, { passive: true });
        window.addEventListener('pointermove', handlePointerMove, { passive: true });
        document.documentElement.addEventListener('pointerleave', handlePointerLeave);
        document.addEventListener('visibilitychange', handleVisibility);

        return () => {
            disposed = true;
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
    }, []);

    return (
        <div ref={fieldRef} className={styles.field}>
            <canvas ref={canvasRef} className={styles.asciiCanvas} aria-hidden="true" />
        </div>
    );
}
