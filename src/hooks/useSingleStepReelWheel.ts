"use client";

import { useEffect, useRef, type RefObject } from "react";

interface UseSingleStepReelWheelOptions {
  scrollerRef: RefObject<HTMLDivElement | null>;
  activeIndex: number;
  maxIndex: number;
  enabled: boolean;
  /** Re-binds listeners when the scroller DOM node mounts/remounts. */
  rebindKey?: string | number;
  /** Called when the user moves to a new slide index (via touch snap, wheel, or keyboard). */
  onStepToIndex: (nextIndex: number) => void;
  /** Optional pull-to-refresh callbacks when pulling down at slide 0. */
  onTopPullChange?: (distance: number) => void;
  onTopPullRelease?: (distance: number) => void;
  onTopPullTrigger?: () => void;
}

const WHEEL_STEP_THRESHOLD_PX = 20;
const WHEEL_MIN_COOLDOWN_MS = 220;
const WHEEL_QUIET_GAP_MS = 120;
const WHEEL_IDLE_RESET_MS = 120;
const SNAP_ANIMATION_MS = 155;

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

/**
 * Hybrid single-step Reels navigator:
 * - Mobile / Touch: lets the OS GPU compositor handle 60/120fps native touch scrolling
 *   paired with CSS `snap-y snap-mandatory` + `scroll-snap-stop: always` (`snap-always`),
 *   giving silky-smooth Instagram-feel swiping with zero main-thread jank and strict
 *   1-clip stop per swipe. Only observes top-of-feed pull-to-refresh passively.
 * - Desktop Wheel / Trackpad & Keyboard: intercepts wheel bursts with an inertia-draining
 *   lock so 1 flick = strictly 1 clip, animated smoothly over 155ms.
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
  const isProgrammaticAnimatingRef = useRef(false);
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
      if (isProgrammaticAnimatingRef.current) {
        isProgrammaticAnimatingRef.current = false;
        container.style.scrollSnapType = "";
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

      isProgrammaticAnimatingRef.current = true;
      container.style.scrollSnapType = "none";

      const startTime = performance.now();
      const stepFrame = (now: number) => {
        const elapsed = now - startTime;
        const progress = Math.min(1, elapsed / SNAP_ANIMATION_MS);
        container.scrollTop = startTop + distance * easeOutCubic(progress);
        if (progress < 1) {
          animFrameRef.current = requestAnimationFrame(stepFrame);
        } else {
          container.scrollTop = targetTop;
          container.style.scrollSnapType = "";
          isProgrammaticAnimatingRef.current = false;
          animFrameRef.current = null;
        }
      };
      animFrameRef.current = requestAnimationFrame(stepFrame);
    };

    const commitProgrammaticStep = (targetIndex: number) => {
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

    const findInnerScrollable = (
      target: EventTarget | null
    ): HTMLElement | null => {
      if (!(target instanceof Element)) return null;
      return target.closest<HTMLElement>('[data-inner-scroll="true"]');
    };

    // 1. NATIVE SCROLL SYNC (tracks mobile GPU-composited touch swipes cleanly)
    const handleNativeScroll = () => {
      if (isProgrammaticAnimatingRef.current) return;
      const cardHeight = container.clientHeight;
      if (cardHeight <= 0) return;

      const nextIndex = Math.max(
        0,
        Math.min(maxIndexRef.current, Math.round(container.scrollTop / cardHeight))
      );
      if (nextIndex !== activeIndexRef.current) {
        activeIndexRef.current = nextIndex;
        onStepToIndexRef.current(nextIndex);
      }
    };

    // 2. DESKTOP WHEEL / TRACKPAD — inertia-draining single-step lock (1 flick = 1 clip)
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
        container.scrollTop <= 2 &&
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
        if (
          incomingDir !== wheelLastDirRef.current &&
          now >= wheelMinUnlockAtRef.current
        ) {
          wheelLockedRef.current = false;
        } else {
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

      const currentIdx = Math.round(container.scrollTop / cardHeight);
      const targetIdx = Math.max(
        0,
        Math.min(maxIndexRef.current, currentIdx + direction)
      );

      wheelLockedRef.current = true;
      wheelLastDirRef.current = direction;
      wheelMinUnlockAtRef.current = now + WHEEL_MIN_COOLDOWN_MS;
      scheduleWheelUnlock();

      if (targetIdx !== currentIdx) {
        commitProgrammaticStep(targetIdx);
      }
    };

    // 3. PASSIVE TOP PULL-TO-REFRESH ON MOBILE (never blocks native touch scrolling!)
    let pullStartY: number | null = null;
    let currentPullDistance = 0;

    const handleTouchStart = (e: TouchEvent) => {
      cancelAnimation();
      if (
        !onTopPullChangeRef.current ||
        e.touches.length !== 1 ||
        activeIndexRef.current !== 0 ||
        container.scrollTop > 2
      ) {
        pullStartY = null;
        currentPullDistance = 0;
        return;
      }
      pullStartY = e.touches[0].clientY;
      currentPullDistance = 0;
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (pullStartY === null || e.touches.length !== 1) return;
      if (container.scrollTop > 2) {
        pullStartY = null;
        if (currentPullDistance > 0) {
          currentPullDistance = 0;
          onTopPullChangeRef.current?.(0);
        }
        return;
      }
      const dy = e.touches[0].clientY - pullStartY;
      if (dy > 0) {
        currentPullDistance = Math.min(92, dy * 0.48);
        onTopPullChangeRef.current?.(currentPullDistance);
      } else if (currentPullDistance > 0) {
        currentPullDistance = 0;
        onTopPullChangeRef.current?.(0);
      }
    };

    const handleTouchEnd = () => {
      if (pullStartY === null) return;
      pullStartY = null;
      const releasedPull = currentPullDistance;
      currentPullDistance = 0;
      if (releasedPull > 0) {
        onTopPullReleaseRef.current?.(releasedPull);
      }
    };

    // 4. KEYBOARD NAVIGATION (ArrowDown/ArrowUp/PageDown/PageUp)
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
        commitProgrammaticStep(activeIndexRef.current + 1);
      } else if (e.key === "ArrowUp" || e.key === "PageUp") {
        e.preventDefault();
        commitProgrammaticStep(activeIndexRef.current - 1);
      }
    };

    container.addEventListener("scroll", handleNativeScroll, { passive: true });
    container.addEventListener("wheel", handleWheel, { passive: false });
    container.addEventListener("touchstart", handleTouchStart, { passive: true });
    container.addEventListener("touchmove", handleTouchMove, { passive: true });
    container.addEventListener("touchend", handleTouchEnd, { passive: true });
    container.addEventListener("touchcancel", handleTouchEnd, { passive: true });
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      cancelAnimation();
      container.removeEventListener("scroll", handleNativeScroll);
      container.removeEventListener("wheel", handleWheel);
      container.removeEventListener("touchstart", handleTouchStart);
      container.removeEventListener("touchmove", handleTouchMove);
      container.removeEventListener("touchend", handleTouchEnd);
      container.removeEventListener("touchcancel", handleTouchEnd);
      window.removeEventListener("keydown", handleKeyDown);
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
