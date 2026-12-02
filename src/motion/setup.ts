'use client';

import { gsap } from 'gsap';
import {
  ease,
  isTouch,
  onPage,
  onScroll,
  prefersReducedMotion,
  setLoaderExit,
  setLoaderFormat,
  setTransition,
} from '@/engine';
import { startIdle } from './idle';

function initButtonFills() {
  return onPage(() => {
    if (isTouch() || prefersReducedMotion()) return;
    const off: (() => void)[] = [];
    document.querySelectorAll<HTMLElement>('[data-fill]').forEach((btn) => {
      const fill = btn.querySelector<HTMLElement>('.btn__fill');
      if (!fill) return;
      const from = (e: PointerEvent) => {
        const r = btn.getBoundingClientRect();
        return `${e.clientX - r.left}px ${e.clientY - r.top}px`;
      };
      let closed = true;
      const open = (at: string) => {
        if (closed) gsap.set(fill, { clipPath: `circle(0% at ${at})` });
        closed = false;
        btn.classList.add('is-filled');
        gsap.to(fill, {
          clipPath: `circle(150% at ${at})`,
          duration: 0.45,
          ease: ease.soft,
          overwrite: true,
        });
      };
      const close = (at: string) => {
        btn.classList.remove('is-filled');
        gsap.to(fill, {
          clipPath: `circle(0% at ${at})`,
          duration: 0.4,
          ease: ease.soft,
          overwrite: true,
          onComplete: () => {
            closed = true;
          },
        });
      };
      const enter = (e: PointerEvent) => open(from(e));
      const leave = (e: PointerEvent) => close(from(e));
      const focus = () => btn.matches(':focus-visible') && open('50% 50%');
      const blur = () => close('50% 50%');
      btn.addEventListener('pointerenter', enter);
      btn.addEventListener('pointerleave', leave);
      btn.addEventListener('focus', focus);
      btn.addEventListener('blur', blur);
      off.push(() => {
        btn.removeEventListener('pointerenter', enter);
        btn.removeEventListener('pointerleave', leave);
        btn.removeEventListener('focus', focus);
        btn.removeEventListener('blur', blur);
      });
    });
    return () => off.forEach((f) => f());
  });
}

export function setupMotion() {
  setLoaderFormat((p) => `${String(Math.round(p)).padStart(3, '0')}%`);

  setLoaderExit((root) =>
    gsap
      .timeline()
      .to(root.querySelectorAll('[data-loader-out]'), {
        yPercent: -110,
        duration: 0.48,
        ease: ease.inOut,
        stagger: 0.04,
      })
      .to(
        root,
        {
          clipPath: 'inset(0% 0% 100% 0%)',
          duration: 0.65,
          ease: ease.inOut,
        },
        '-=0.25'
      )
  );

  // Light porcelain-steel curtain sweep across content (leaves header steady)
  setTransition({
    leave: (c) =>
      gsap
        .timeline()
        .set(c, { autoAlpha: 1 })
        .fromTo(
          c.querySelector('.curtain__panel'),
          { xPercent: -100, yPercent: 0 },
          { xPercent: 0, duration: 0.38, ease: ease.inOut }
        ),
    enter: (c) =>
      gsap
        .timeline()
        .to(c.querySelector('.curtain__panel'), {
          xPercent: 100,
          duration: 0.42,
          ease: ease.inOut,
        })
        .set(c, { autoAlpha: 0 }),
  });

  // Step frame aside slightly when scrolling deep
  let lastY = 0;
  onScroll(({ y }) => {
    if (Math.abs(y - lastY) < 4) return;
    document.documentElement.classList.toggle('frame-away', y > 180 && y > lastY);
    lastY = y;
  });

  startIdle();
  initButtonFills();
}
