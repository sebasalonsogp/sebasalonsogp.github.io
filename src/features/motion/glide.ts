// Links to a section of the same page ("See the list instead", the nav, the footer's "Back to
// the system ↑") glide there instead of jumping. Only these clicks: the page has no global
// smooth scrolling, so scripted scrolls and every other link keep their behaviour. Like a
// native jump it updates the hash and moves focus to the section. Instant with reduced motion.

import { reducedMotion } from './motion';

export function glideSectionLinks(): void {
  document.addEventListener('click', (event) => {
    if (event.defaultPrevented || event.button !== 0) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = (event.target as Element | null)?.closest<HTMLAnchorElement>('a[href*="#"]');
    if (!link?.hash || link.origin !== location.origin || link.pathname !== location.pathname) {
      return;
    }
    const target = document.getElementById(decodeURIComponent(link.hash.slice(1)));
    if (!target?.matches('section')) return;
    event.preventDefault();
    history.replaceState(history.state, '', link.hash);
    target.scrollIntoView({ behavior: reducedMotion.matches ? 'auto' : 'smooth', block: 'start' });
    if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
    target.focus({ preventScroll: true });
  });
}
