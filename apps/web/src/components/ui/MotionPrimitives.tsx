"use client";

import React, { useEffect, useRef, useState } from "react";

interface RiseInProps {
  children: React.ReactNode;
  className?: string;
  delayMs?: number;
  distancePx?: number;
}

/**
 * Smooth rise-on-scroll animation for text blocks, headings, cards, and elements.
 */
export function RiseIn({
  children,
  className = "",
  delayMs = 0,
  distancePx = 22,
}: RiseInProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.06, rootMargin: "0px 0px -20px 0px" }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      style={{
        transitionDelay: `${delayMs}ms`,
        transform: visible ? "translate3d(0, 0, 0)" : `translate3d(0, ${distancePx}px, 0)`,
        opacity: visible ? 1 : 0,
      }}
      className={`transition-[transform,opacity] duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] will-change-transform ${className}`}
    >
      {children}
    </div>
  );
}

interface WriteOnTextProps {
  text: string;
  className?: string;
  speedMs?: number;
  startDelayMs?: number;
  showCursor?: boolean;
}

/**
 * Scroll-triggered architectural write-on text reveal.
 */
export function WriteOnText({
  text,
  className = "",
  speedMs = 24,
  startDelayMs = 80,
  showCursor = true,
}: WriteOnTextProps) {
  const ref = useRef<HTMLSpanElement | null>(null);
  const [started, setStarted] = useState(false);
  const [shownCount, setShownCount] = useState(0);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setStarted(true);
          observer.disconnect();
        }
      },
      { threshold: 0.1 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    setShownCount(0);
  }, [text]);

  useEffect(() => {
    if (!started) return;
    let frameTimer: ReturnType<typeof setTimeout> | null = null;
    let stepTimer: ReturnType<typeof setInterval> | null = null;

    frameTimer = setTimeout(() => {
      let current = 0;
      stepTimer = setInterval(() => {
        current += 1;
        setShownCount(current);
        if (current >= text.length && stepTimer) {
          clearInterval(stepTimer);
        }
      }, speedMs);
    }, startDelayMs);

    return () => {
      if (frameTimer) clearTimeout(frameTimer);
      if (stepTimer) clearInterval(stepTimer);
    };
  }, [started, text, speedMs, startDelayMs]);

  const finished = shownCount >= text.length;

  return (
    <span ref={ref} className={`relative inline ${className}`} aria-label={text}>
      <span aria-hidden="true">{text.slice(0, shownCount)}</span>
      {showCursor && started && !finished && (
        <span
          aria-hidden="true"
          className="inline-block w-[2px] h-[0.92em] align-[-0.08em] ml-0.5 bg-current animate-pulse"
        />
      )}
    </span>
  );
}

interface AnimatedNumberProps {
  value: number;
  decimals?: number;
  prefix?: string;
  suffix?: string;
  durationMs?: number;
  className?: string;
}

/**
 * Smooth count-up / transition counter triggered on scroll and whenever live values update.
 */
export function AnimatedNumber({
  value,
  decimals = 2,
  prefix = "",
  suffix = "",
  durationMs = 900,
  className = "",
}: AnimatedNumberProps) {
  const ref = useRef<HTMLSpanElement | null>(null);
  const [inView, setInView] = useState(false);
  const [displayVal, setDisplayVal] = useState(0);
  const prevRef = useRef(0);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setInView(true);
          observer.disconnect();
        }
      },
      { threshold: 0.1 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!inView || !Number.isFinite(value)) return;
    const startVal = prevRef.current;
    const delta = value - startVal;
    if (Math.abs(delta) < 1e-9) {
      setDisplayVal(value);
      return;
    }

    let rafId = 0;
    const startTime = performance.now();

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / durationMs);
      // Smooth easeOutExpo curve
      const eased = t === 1 ? 1 : 1 - Math.pow(2, -10 * t);
      const next = startVal + delta * eased;
      setDisplayVal(next);
      if (t < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        prevRef.current = value;
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [inView, value, durationMs]);

  const formatted = Number.isFinite(displayVal)
    ? displayVal.toLocaleString("en-US", {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
      })
    : (0).toFixed(decimals);

  return (
    <span ref={ref} className={`tabular-nums ${className}`}>
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
}
