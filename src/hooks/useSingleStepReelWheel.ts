"use client";

import { useEffect, useRef, type RefObject } from "react";

interface UseSingleStepReelWheelOptions {
  scrollerRef: RefObject<HTMLDivElement | null>;
  activeIndex: number;
  maxIndex: number;
  enabled: boolean;
  /** Re-binds listeners when the scroller DOM node mounts/remounts. */
  rebindKey?: string | number;
  /** Called immediately when a single-step gesture commits to a new slide index. */
  onStepToIndex: (nextIndex: number) => void;
  /** Optional pull-to-refresh callbacks when dragging/scrolling up at slide 0. */
  onTopPullChange?: (distance: number) => void;
  onTopPullRelease?: (distance: number) => void;
  onTopPullTrigger?: () => void;
}

const WHEEL_STEP_THRESHOLD_PX = 20;
const WHEEL_MIN_COOLDOWN_MS = 220;
const WHEEL_QUIET_GAP_MS = 120;
const WHEEL_IDLE_RESET_MS = 120;
const SNAP_ANIMATION_MS = 155;
const TOUCH_AXIS_LOCK_PX = 6;

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

/**
 * Deterministic 1-clip-per-gesture vertical Reels navigator for touch, wheel/trackpad,
 * and keyboard arrows.
 *
 * Designed to pair with `overflow-y-hidden` on the scroller so browser momentum
 * can NEVER skip past multiple clips in one flick or forceful swipe:
 * - Touch swipe: 1:1 live finger tracking clamped strictly within +/- 1 slide,
 *   committing at most +/- 1 clip on release with a smooth 230ms ease-out snap.
 * - Wheel / trackpad: stays locked until the ENTIRE inertial wheel stream ends
 *   (180ms quiet gap + minimum cooldown), so a long trackpad flick triggers
 *   strictly ONE clip change instead of cascading through clips 6 -> 7 -> 8.
 * - Inner scrollables marked `data-inner-scroll="true"` (e.g. All Caught Up)
 *   scroll natively inside themselves, and only step back to the previous clip
 *   when scrolling/swiping up at their very top.
 */
export function useSingleStepReelWheel({
  scrollerRef,
  activeIndex,
  maxIndex,
  enabled,
  rebindKey,
  onStepToIndex,
  onTopPullChange,
  onTopPullRelease,
  onTopPullTrigger,
}: UseSingleStepReelWheelOptions) {
  const activeIndexRef = useRef(activeIndex);
  const maxIndexRef = useRef(maxIndex);
  const onStepToIndexRef = useRef(onStepToIndex);
  const onTopPullChangeRef = useRef(onTopPullChange);
  const onTopPullReleaseRef = useRef(onTopPullRelease);
  const onTopPullTriggerRef = useRef(onTopPullTrigger);

  const animFrameRef = useRef<number | null>(null);
  const wheelLockedRef = useRef(false);
  const wheelMinUnlockAtRef = useRef(0);
  const wheelLastDirRef = useRef<number>(0);
  const wheelAccumRef = useRef(0);
  const wheelQuietTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wheelIdleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wheelPullAccumRef = useRef(0);
  const wheelPullResetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null
  );

  useEffect(() => {
    activeIndexRef.current = activeIndex;
  }, [activeIndex]);

  useEffect(() => {
    maxIndexRef.current = maxIndex;
  }, [maxIndex]);

  useEffect(() => {
    onStepToIndexRef.current = onStepToIndex;
    onTopPullChangeRef.current = onTopPullChange;
    onTopPullReleaseRef.current = onTopPullRelease;
    onTopPullTriggerRef.current = onTopPullTrigger;
  }, [onStepToIndex, onTopPullChange, onTopPullRelease, onTopPullTrigger]);

  useEffect(() => {
    const container = scrollerRef.current;
    if (!container || !enabled) return;

    const cancelAnimation = () => {
      if (animFrameRef.current !== null) {
        cancelAnimationFrame(animFrameRef.current);
        animFrameRef.current = null;
      }
    };

    const animateToIndex = (targetIndex: number) => {
      const cardHeight = container.clientHeight;
      if (cardHeight <= 0) return;

      cancelAnimation();
      const targetTop = targetIndex * cardHeight;
      const startTop = container.scrollTop;
      const distance = targetTop - startTop;

      const prefersReducedMotion =
        typeof window !== "undefined" &&
        window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

      if (Math.abs(distance) < 1 || prefersReducedMotion) {
        container.scrollTop = targetTop;
        return;
      }

      const startTime = performance.now();
      const stepFrame = (now: number) => {
        const elapsed = now - startTime;
        const progress = Math.min(1, elapsed / SNAP_ANIMATION_MS);
        container.scrollTop = startTop + distance * easeOutCubic(progress);
        if (progress < 1) {
          animFrameRef.current = requestAnimationFrame(stepFrame);
        } else {
          container.scrollTop = targetTop;
          animFrameRef.current = null;
        }
      };
      animFrameRef.current = requestAnimationFrame(stepFrame);
    };

    const commitStep = (targetIndex: number) => {
      const clamped = Math.max(0, Math.min(maxIndexRef.current, targetIndex));
      if (clamped !== activeIndexRef.current) {
        activeIndexRef.current = clamped;
        onStepToIndexRef.current(clamped);
      }
      animateToIndex(clamped);
    };

    const scheduleWheelUnlock = () => {
      if (wheelQuietTimerRef.current) {
        clearTimeout(wheelQuietTimerRef.current);
      }
      wheelQuietTimerRef.current = setTimeout(() => {
        const remaining = wheelMinUnlockAtRef.current - Date.now();
        if (remaining > 0) {
          wheelQuietTimerRef.current = setTimeout(() => {
            wheelLockedRef.current = false;
            wheelQuietTimerRef.current = null;
          }, remaining);
        } else {
          wheelLockedRef.current = false;
          wheelQuietTimerRef.current = null;
        }
      }, WHEEL_QUIET_GAP_MS);
    };

    const findInnerScrollable = (target: EventTarget | null): HTMLElement | null => {
      if (!(target instanceof Element)) return null;
      return target.closest<HTMLElement>('[data-inner-scroll="true"]');
    };

    // 1. WHEEL / TRACKPAD HANDLER — drains full inertia burst so 1 flick = strictly 1 clip
    const handleWheel = (e: WheelEvent) => {
      if (e.ctrlKey || Math.abs(e.deltaY) < Math.abs(e.deltaX)) {
        return;
      }

      const cardHeight = container.clientHeight;
      if (cardHeight <= 0) return;

      const innerScroll = findInnerScrollable(e.target);
      if (innerScroll) {
        const canScrollDown =
          innerScroll.scrollTop + innerScroll.clientHeight <
          innerScroll.scrollHeight - 2;
        const canScrollUp = innerScroll.scrollTop > 2;
        if ((e.deltaY > 0 && canScrollDown) || (e.deltaY < 0 && canScrollUp)) {
          return;
        }
      }

      // Upward pull-to-refresh at clip 0
      if (
        activeIndexRef.current === 0 &&
        e.deltaY < 0 &&
        onTopPullChangeRef.current &&
        onTopPullTriggerRef.current
      ) {
        e.preventDefault();
        wheelPullAccumRef.current += Math.abs(e.deltaY);
        onTopPullChangeRef.current(
          Math.min(84, wheelPullAccumRef.current * 0.45)
        );
        if (wheelPullResetTimerRef.current) {
          clearTimeout(wheelPullResetTimerRef.current);
        }
        if (wheelPullAccumRef.current >= 145) {
          wheelPullAccumRef.current = 0;
          onTopPullTriggerRef.current();
          return;
        }
        wheelPullResetTimerRef.current = setTimeout(() => {
          wheelPullAccumRef.current = 0;
          onTopPullChangeRef.current?.(0);
        }, 260);
        return;
      }

      e.preventDefault();

      const now = Date.now();
      const incomingDir = e.deltaY > 0 ? 1 : -1;

      if (wheelLockedRef.current) {
        // Allow deliberate opposite-direction scroll once minimum animation time has passed
        if (
          incomingDir !== wheelLastDirRef.current &&
          now >= wheelMinUnlockAtRef.current
        ) {
          wheelLockedRef.current = false;
        } else {
          // Keep extending quiet-gap timer while inertia events keep firing
          wheelAccumRef.current = 0;
          scheduleWheelUnlock();
          return;
        }
      }

      wheelAccumRef.current += e.deltaY;
      if (wheelIdleTimerRef.current) {
        clearTimeout(wheelIdleTimerRef.current);
      }
      wheelIdleTimerRef.current = setTimeout(() => {
        wheelAccumRef.current = 0;
      }, WHEEL_IDLE_RESET_MS);

      if (Math.abs(wheelAccumRef.current) < WHEEL_STEP_THRESHOLD_PX) {
        return;
      }

      const direction = wheelAccumRef.current > 0 ? 1 : -1;
      wheelAccumRef.current = 0;

      const currentIdx = activeIndexRef.current;
      const targetIdx = Math.max(
        0,
        Math.min(maxIndexRef.current, currentIdx + direction)
      );

      wheelLockedRef.current = true;
      wheelLastDirRef.current = direction;
      wheelMinUnlockAtRef.current = now + WHEEL_MIN_COOLDOWN_MS;
      scheduleWheelUnlock();

      if (targetIdx !== currentIdx) {
        commitStep(targetIdx);
      }
    };

    // 2. TOUCH SWIPE HANDLER — 1:1 live drag clamped strictly to +/- 1 clip
    let touchActive = false;
    let axisLocked: "none" | "vertical" | "horizontal" = "none";
    let touchStartX = 0;
    let touchStartY = 0;
    let touchLastY = 0;
    let touchStartTime = 0;
    let touchStartIndex = 0;
    let touchStartScrollTop = 0;
    let touchPullDistance = 0;
    let touchInnerScroll: HTMLElement | null = null;

    const handleTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) return;
      const target = e.target;
      // Do not hijack drags on the video timeline scrubber
      if (target instanceof Element && target.closest('[role="progressbar"]')) {
        return;
      }

      const touch = e.touches[0];
      const cardHeight = container.clientHeight;
      if (cardHeight <= 0) return;

      cancelAnimation();
      touchActive = true;
      axisLocked = "none";
      touchStartX = touch.clientX;
      touchStartY = touch.clientY;
      touchLastY = touch.clientY;
      touchStartTime = Date.now();
      touchStartIndex = activeIndexRef.current;
      touchStartScrollTop = touchStartIndex * cardHeight;
      touchPullDistance = 0;
      touchInnerScroll = findInnerScrollable(target);
      // Ensure clean baseline before tracking finger movement
      container.scrollTop = touchStartScrollTop;
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (!touchActive || e.touches.length !== 1) return;
      const touch = e.touches[0];
      const dx = touch.clientX - touchStartX;
      const dy = touch.clientY - touchStartY;

      if (axisLocked === "none") {
        if (Math.abs(dx) < TOUCH_AXIS_LOCK_PX && Math.abs(dy) < TOUCH_AXIS_LOCK_PX) {
          return;
        }
        axisLocked = Math.abs(dy) >= Math.abs(dx) ? "vertical" : "horizontal";
      }

      if (axisLocked !== "vertical") return;

      // Respect inner scrollable slides (e.g. Caught-Up screen) unless pulling past their edge
      if (touchInnerScroll) {
        const draggingDownToScrollUp = dy > 0;
        const draggingUpToScrollDown = dy < 0;
        const canScrollUp = touchInnerScroll.scrollTop > 2;
        const canScrollDown =
          touchInnerScroll.scrollTop + touchInnerScroll.clientHeight <
          touchInnerScroll.scrollHeight - 2;
        if (
          (draggingDownToScrollUp && canScrollUp) ||
          (draggingUpToScrollDown && canScrollDown)
        ) {
          return;
        }
      }

      const cardHeight = container.clientHeight;
      if (cardHeight <= 0) return;
      touchLastY = touch.clientY;

      // Pull-to-refresh when dragging downward at clip 0
      if (touchStartIndex === 0 && dy > 0 && onTopPullChangeRef.current) {
        e.preventDefault();
        touchPullDistance = Math.min(92, dy * 0.48);
        onTopPullChangeRef.current(touchPullDistance);
        container.scrollTop = 0;
        return;
      }

      e.preventDefault();

      // Clamp drag strictly within +/- 92% of a single slide height so 1 swipe can NEVER pass 2 clips
      let clampedDrag = dy;
      if (touchStartIndex === 0 && dy > 0) {
        clampedDrag = Math.min(cardHeight * 0.18, dy * 0.2);
      } else if (touchStartIndex >= maxIndexRef.current && dy < 0) {
        clampedDrag = Math.max(-cardHeight * 0.18, dy * 0.2);
      } else {
        const maxDrag = cardHeight * 0.92;
        clampedDrag = Math.max(-maxDrag, Math.min(maxDrag, dy));
      }

      container.scrollTop = Math.max(0, touchStartScrollTop - clampedDrag);
    };

    const handleTouchEnd = () => {
      if (!touchActive) return;
      touchActive = false;

      if (touchPullDistance > 0 && onTopPullReleaseRef.current) {
        const finalPull = touchPullDistance;
        touchPullDistance = 0;
        onTopPullReleaseRef.current(finalPull);
        return;
      }

      if (axisLocked !== "vertical") return;

      const cardHeight = container.clientHeight;
      if (cardHeight <= 0) return;

      const dragDistance = touchStartY - touchLastY; // positive = swipe up (next clip)
      const elapsed = Math.max(1, Date.now() - touchStartTime);
      const velocity = Math.abs(dragDistance) / elapsed; // px/ms

      const distanceThreshold = Math.min(54, cardHeight * 0.1);
      const shouldCommit =
        Math.abs(dragDistance) >= distanceThreshold ||
        (Math.abs(dragDistance) >= 18 && velocity >= 0.22);

      let targetIndex = touchStartIndex;
      if (shouldCommit) {
        if (dragDistance > 0) {
          targetIndex = Math.min(maxIndexRef.current, touchStartIndex + 1);
        } else if (dragDistance < 0) {
          targetIndex = Math.max(0, touchStartIndex - 1);
        }
      }

      commitStep(targetIndex);
    };

    // 3. KEYBOARD NAVIGATION (ArrowDown/ArrowUp/PageDown/PageUp) — strictly +/- 1 clip
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target;
      if (
        target instanceof HTMLElement &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.key === "ArrowDown" || e.key === "PageDown") {
        e.preventDefault();
        commitStep(activeIndexRef.current + 1);
      } else if (e.key === "ArrowUp" || e.key === "PageUp") {
        e.preventDefault();
        commitStep(activeIndexRef.current - 1);
      }
    };

    // 4. VIEWPORT RESIZE ALIGNMENT — keeps active slide pixel-aligned when mobile URL bar resizes
    const handleResize = () => {
      cancelAnimation();
      const cardHeight = container.clientHeight;
      if (cardHeight > 0) {
        container.scrollTop = activeIndexRef.current * cardHeight;
      }
    };

    container.addEventListener("wheel", handleWheel, { passive: false });
    container.addEventListener("touchstart", handleTouchStart, { passive: true });
    container.addEventListener("touchmove", handleTouchMove, { passive: false });
    container.addEventListener("touchend", handleTouchEnd, { passive: true });
    container.addEventListener("touchcancel", handleTouchEnd, { passive: true });
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("resize", handleResize);

    return () => {
      cancelAnimation();
      container.removeEventListener("wheel", handleWheel);
      container.removeEventListener("touchstart", handleTouchStart);
      container.removeEventListener("touchmove", handleTouchMove);
      container.removeEventListener("touchend", handleTouchEnd);
      container.removeEventListener("touchcancel", handleTouchEnd);
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("resize", handleResize);
      if (wheelQuietTimerRef.current) {
        clearTimeout(wheelQuietTimerRef.current);
        wheelQuietTimerRef.current = null;
      }
      if (wheelIdleTimerRef.current) {
        clearTimeout(wheelIdleTimerRef.current);
        wheelIdleTimerRef.current = null;
      }
      if (wheelPullResetTimerRef.current) {
        clearTimeout(wheelPullResetTimerRef.current);
        wheelPullResetTimerRef.current = null;
      }
    };
  }, [scrollerRef, enabled, rebindKey]);
}
