'use client';

import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { useDocumentScrollProgress } from '@/features/portfolio/hooks/useDocumentScrollProgress';
import { clamp01 } from '@/features/portfolio/lib/scrollbar-lens';
import styles from './portfolio.module.css';

type PortfolioScrollbarProps = {
    label: string;
};

const KEYBOARD_STEP = 0.035;
const KEYBOARD_PAGE = 0.12;
/** The thumb never gets shorter than this, so it stays easy to grab on a long page. */
const MIN_THUMB = 36;

/**
 * A thin rounded overlay scrollbar in the manner of macOS: the thumb's length
 * shows how much of the page is on screen and it widens under the pointer.
 */
export function PortfolioScrollbar({ label }: PortfolioScrollbarProps) {
    const trackRef = useRef<HTMLDivElement>(null);
    const thumbRef = useRef<HTMLDivElement>(null);
    const controlRef = useRef<HTMLDivElement>(null);
    const draggingRef = useRef(false);
    const activePointerIdRef = useRef<number | null>(null);
    const activeTouchIdRef = useRef<number | null>(null);
    const [thumbSize, setThumbSize] = useState(MIN_THUMB);
    const { readProgress, writeProgress } = useDocumentScrollProgress();

    const paint = useCallback((progress: number) => {
        const track = trackRef.current;
        const thumb = thumbRef.current;
        const control = controlRef.current;
        if (!track || !thumb || !control) return;

        const next = clamp01(progress);
        const travel = Math.max(track.clientHeight - thumb.offsetHeight, 0);
        thumb.style.transform = `translate3d(0, ${(next * travel).toFixed(1)}px, 0)`;

        control.setAttribute('aria-valuenow', String(Math.round(next * 100)));
    }, []);

    const progressFromClientY = useCallback((clientY: number) => {
        const track = trackRef.current;
        const thumb = thumbRef.current;
        if (!track || !thumb) return 0;
        const rect = track.getBoundingClientRect();
        const size = thumb.offsetHeight;
        // The pointer holds the middle of the thumb.
        return clamp01((clientY - rect.top - size / 2) / Math.max(rect.height - size, 1));
    }, []);

    const seekToClientY = useCallback((clientY: number) => {
        const progress = progressFromClientY(clientY);
        writeProgress(progress);
        paint(progress);
    }, [paint, progressFromClientY, writeProgress]);

    useEffect(() => {
        const track = trackRef.current;
        if (!track) return;

        function syncThumbSize() {
            if (!track) return;
            const visible = window.innerHeight / Math.max(document.documentElement.scrollHeight, 1);
            const next = Math.round(Math.max(MIN_THUMB, track.clientHeight * visible));
            setThumbSize((current) => (current === next ? current : next));
        }

        syncThumbSize();
        window.addEventListener('resize', syncThumbSize);
        if (typeof ResizeObserver === 'undefined') {
            return () => window.removeEventListener('resize', syncThumbSize);
        }

        const observer = new ResizeObserver(syncThumbSize);
        observer.observe(track);
        observer.observe(document.body);
        return () => {
            observer.disconnect();
            window.removeEventListener('resize', syncThumbSize);
        };
    }, []);

    useEffect(() => {
        function handleScroll() {
            if (draggingRef.current) return;
            paint(readProgress());
        }

        paint(readProgress());
        window.addEventListener('scroll', handleScroll, { passive: true });
        window.addEventListener('resize', handleScroll, { passive: true });
        return () => {
            window.removeEventListener('scroll', handleScroll);
            window.removeEventListener('resize', handleScroll);
        };
    }, [paint, readProgress, thumbSize]);

    const stopDragging = useCallback(() => {
        if (!draggingRef.current) return;
        draggingRef.current = false;
        activePointerIdRef.current = null;
        activeTouchIdRef.current = null;
        controlRef.current?.removeAttribute('data-dragging');
    }, []);

    useEffect(() => {
        const control = controlRef.current;
        if (!control) return;
        const activeControl = control;

        function handlePointerMove(event: PointerEvent) {
            if (
                !draggingRef.current ||
                activeTouchIdRef.current !== null ||
                event.pointerId !== activePointerIdRef.current
            ) return;
            event.preventDefault();
            seekToClientY(event.clientY);
        }

        function handlePointerEnd(event: PointerEvent) {
            if (!draggingRef.current || event.pointerId !== activePointerIdRef.current) return;
            stopDragging();
        }

        function findTouch(touches: TouchList, identifier: number) {
            for (let index = 0; index < touches.length; index += 1) {
                const touch = touches[index];
                if (touch?.identifier === identifier) return touch;
            }
            return null;
        }

        function handleTouchStart(event: TouchEvent) {
            if (activeTouchIdRef.current !== null) return;
            const touch = event.changedTouches[0];
            if (!touch) return;

            activePointerIdRef.current = null;
            activeTouchIdRef.current = touch.identifier;
            draggingRef.current = true;
            activeControl.setAttribute('data-dragging', 'true');
            seekToClientY(touch.clientY);
            event.preventDefault();
        }

        function handleTouchMove(event: TouchEvent) {
            const touchId = activeTouchIdRef.current;
            if (!draggingRef.current || touchId === null) return;
            const touch = findTouch(event.touches, touchId) ?? findTouch(event.changedTouches, touchId);
            if (!touch) return;

            event.preventDefault();
            seekToClientY(touch.clientY);
        }

        function handleTouchEnd(event: TouchEvent) {
            const touchId = activeTouchIdRef.current;
            if (touchId === null || !findTouch(event.changedTouches, touchId)) return;
            stopDragging();
        }

        window.addEventListener('pointermove', handlePointerMove, { passive: false });
        window.addEventListener('pointerup', handlePointerEnd);
        window.addEventListener('pointercancel', handlePointerEnd);
        activeControl.addEventListener('touchstart', handleTouchStart, { passive: false });
        window.addEventListener('touchmove', handleTouchMove, { passive: false });
        window.addEventListener('touchend', handleTouchEnd);
        window.addEventListener('touchcancel', handleTouchEnd);
        return () => {
            window.removeEventListener('pointermove', handlePointerMove);
            window.removeEventListener('pointerup', handlePointerEnd);
            window.removeEventListener('pointercancel', handlePointerEnd);
            activeControl.removeEventListener('touchstart', handleTouchStart);
            window.removeEventListener('touchmove', handleTouchMove);
            window.removeEventListener('touchend', handleTouchEnd);
            window.removeEventListener('touchcancel', handleTouchEnd);
        };
    }, [seekToClientY, stopDragging]);

    function handlePointerDown(event: ReactPointerEvent<HTMLDivElement>) {
        if (event.pointerType === 'touch' && 'ontouchstart' in window) return;
        if (event.button !== 0) return;

        draggingRef.current = true;
        activePointerIdRef.current = event.pointerId;
        controlRef.current?.setAttribute('data-dragging', 'true');
        try {
            controlRef.current?.setPointerCapture?.(event.pointerId);
        } catch {
            // Global pointer listeners keep the drag working if capture is unavailable.
        }
        seekToClientY(event.clientY);
        event.preventDefault();
    }

    function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
        const current = readProgress();
        let next = current;

        if (event.key === 'ArrowDown' || event.key === 'ArrowRight' || event.key === 'PageDown') {
            next = current + (event.key === 'PageDown' ? KEYBOARD_PAGE : KEYBOARD_STEP);
        } else if (event.key === 'ArrowUp' || event.key === 'ArrowLeft' || event.key === 'PageUp') {
            next = current - (event.key === 'PageUp' ? KEYBOARD_PAGE : KEYBOARD_STEP);
        } else if (event.key === 'Home') {
            next = 0;
        } else if (event.key === 'End') {
            next = 1;
        } else {
            return;
        }

        event.preventDefault();
        writeProgress(next);
        paint(next);
    }

    return (
        <div className={styles.scrollbar}>
            <div
                ref={controlRef}
                className={styles.scrollbarControl}
                role="slider"
                aria-label={label}
                aria-orientation="vertical"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={0}
                tabIndex={0}
                onPointerDown={handlePointerDown}
                onPointerUp={stopDragging}
                onPointerCancel={stopDragging}
                onLostPointerCapture={stopDragging}
                onKeyDown={handleKeyDown}
            >
                <div ref={trackRef} className={styles.scrollbarTrack} aria-hidden="true">
                    <div ref={thumbRef} className={styles.scrollbarThumb} style={{ height: thumbSize }} />
                </div>
            </div>
        </div>
    );
}
