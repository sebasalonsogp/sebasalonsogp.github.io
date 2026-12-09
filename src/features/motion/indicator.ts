// Sliding selection indicator (docs/design-spec.md, "Motion and accessibility rules"): a
// container's ::after, drawn in CSS from --ind-x / --ind-w, moves under the active control
// with transform only. It animates from its second placement on, so it never slides in
// from the left on load, and it follows font swaps and resizes.

const watched = new WeakSet<HTMLElement>();

export function placeIndicator(container: HTMLElement, active: HTMLElement): void {
  container.style.setProperty('--ind-x', `${active.offsetLeft}px`);
  container.style.setProperty('--ind-w', String(active.offsetWidth));
  if (container.dataset.indicator === undefined) {
    container.dataset.indicator = '';
    requestAnimationFrame(() => {
      container.dataset.indicator = 'ready';
    });
  }
  if (watched.has(container)) return;
  watched.add(container);
  const replace = () => {
    const current = container.querySelector<HTMLElement>(
      '[aria-selected="true"], [aria-pressed="true"]',
    );
    if (current) placeIndicator(container, current);
  };
  new ResizeObserver(replace).observe(container);
  void document.fonts?.ready.then(replace);
}
