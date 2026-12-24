import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import Lenis from 'lenis';
import { calm } from '../util';

let lenis: Lenis | null = null;

export const scrollToElement = (el: HTMLElement) => (lenis ? lenis.scrollTo(el) : el.scrollIntoView());

/** Smooth scrolling, and headings that rise into place word by word. */
export function startScroll() {
  if (calm) return;
  gsap.registerPlugin(ScrollTrigger, SplitText);

  lenis = new Lenis({ anchors: true, lerp: 0.11 });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((time) => lenis?.raf(time * 1000));
  gsap.ticker.lagSmoothing(0);

  void document.fonts.ready.then(() => {
    document.querySelectorAll('h2').forEach((heading) =>
      SplitText.create(heading, {
        type: 'lines,words',
        mask: 'lines',
        linesClass: 'ln',
        autoSplit: true,
        onSplit: (split) =>
          gsap.from(split.words, {
            yPercent: 115,
            duration: 0.9,
            ease: 'power4.out',
            stagger: 0.06,
            scrollTrigger: { trigger: heading, start: 'top 82%', once: true },
          }),
      }),
    );
  });
}
