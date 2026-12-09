// The explorer's visit panel (docs/design-spec.md, "Visit and landing"): domain and month,
// back, title, one-liner, "The short version" / "Engineering log" tabs, actions, stack tags and
// previous / next. Built from the page's embedded data; hidden panels are inert.

import { domains } from '../../data/taxonomy';
import { formatMonth, skillAnchor } from '../../lib/format';
import { placeIndicator } from '../motion/indicator';
import type { SystemProject } from './system';

export interface PanelHandlers {
  onBack(): void;
  onStep(direction: 1 | -1): void;
  onStopTour(): void;
  /** Any other use of the panel (tabs), which stops a running tour. */
  onInteract(): void;
}

export interface VisitPanel {
  /** Phone-size preview button above the tabs (the landing module fills it). */
  media: HTMLButtonElement;
  show(project: SystemProject, position: number, total: number): void;
  hide(): void;
  focusTitle(): void;
  /** Tour progress: stop `index` (0-based) of `total`, filling the bar over `dwellMs`. */
  showTour(index: number, total: number, dwellMs: number): void;
  hideTour(): void;
  focusStopTour(): void;
  dispose(): void;
}

type Tab = 'brief' | 'log';

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function external(className: string, label: string, href: string): HTMLAnchorElement {
  const link = el('a', className, label);
  link.href = href;
  link.target = '_blank';
  link.rel = 'noopener';
  link.append(el('span', 'sr-only', ' (opens in a new tab)'));
  return link;
}

export function createVisitPanel(hero: HTMLElement, handlers: PanelHandlers): VisitPanel {
  const panel = el('aside', 'explorer-visit');
  panel.setAttribute('aria-labelledby', 'explorer-visit-title');
  panel.inert = true;

  const top = el('div', 'v-top');
  const meta = el('p', 'v-meta eyebrow');
  // The way out comes first and looks like a button: a visit should never feel like a trap.
  const back = el('button', 'v-back v-exit', '← Back to the system ');
  back.type = 'button';
  back.append(el('kbd', undefined, 'Esc'));
  top.append(back, meta);

  const tourBar = el('div', 'tourbar');
  tourBar.hidden = true;
  const tourLabel = el('span', 'tour-label');
  tourLabel.setAttribute('aria-live', 'polite');
  const stopTour = el('button', 'v-back', 'Stop tour');
  stopTour.type = 'button';
  const track = el('div', 'track');
  track.setAttribute('aria-hidden', 'true');
  const fill = el('i');
  track.append(fill);
  tourBar.append(tourLabel, stopTour, track);

  const title = el('h2', 'v-title');
  title.id = 'explorer-visit-title';
  title.tabIndex = -1;
  const one = el('p', 'v-one');
  const media = el('button', 'v-media');
  media.type = 'button';
  media.hidden = true;
  media.setAttribute('aria-label', 'Open the preview full size');

  const tabs = el('div', 'v-tabs');
  tabs.setAttribute('role', 'tablist');
  tabs.setAttribute('aria-label', 'Reading depth');
  const tabButtons: Record<Tab, HTMLButtonElement> = {
    brief: el('button', undefined, 'The short version'),
    log: el('button', undefined, 'Engineering log'),
  };
  const body = el('div', 'v-body');
  body.id = 'explorer-visit-body';
  body.setAttribute('role', 'tabpanel');
  for (const [key, button] of Object.entries(tabButtons) as [Tab, HTMLButtonElement][]) {
    button.type = 'button';
    button.id = `explorer-tab-${key}`;
    button.setAttribute('role', 'tab');
    button.setAttribute('aria-controls', body.id);
    tabs.append(button);
  }

  const actions = el('div', 'v-actions');
  const stack = el('ul', 'v-stack');
  stack.setAttribute('aria-label', 'Stack');

  const nav = el('nav', 'v-nav');
  nav.setAttribute('aria-label', 'Other projects');
  const previous = el('button', undefined, '← Previous');
  const count = el('span', 'count');
  const next = el('button', undefined, 'Next world →');
  previous.type = next.type = 'button';
  nav.append(previous, count, next);

  panel.append(top, tourBar, title, one, media, tabs, body, actions, stack, nav);
  hero.append(panel);

  let project: SystemProject | undefined;
  let tab: Tab = 'brief';

  const setTab = (which: Tab, focus = false) => {
    tab = which;
    for (const [key, button] of Object.entries(tabButtons) as [Tab, HTMLButtonElement][]) {
      const selected = key === which;
      button.setAttribute('aria-selected', String(selected));
      button.tabIndex = selected ? 0 : -1;
      if (selected && focus) button.focus();
    }
    placeIndicator(tabs, tabButtons[which]);
    body.setAttribute('aria-labelledby', tabButtons[which].id);
    body.replaceChildren(el('p', undefined, project ? project[which] : ''));
  };

  const onTabClick = (event: Event) => {
    const key = (event.currentTarget as HTMLElement).id.replace('explorer-tab-', '') as Tab;
    handlers.onInteract();
    setTab(key);
  };
  const onTabKey = (event: KeyboardEvent) => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
    event.preventDefault();
    setTab(tab === 'brief' ? 'log' : 'brief', true);
  };
  for (const button of Object.values(tabButtons)) {
    button.addEventListener('click', onTabClick);
    button.addEventListener('keydown', onTabKey);
  }
  const onBack = () => handlers.onBack();
  const onPrevious = () => handlers.onStep(-1);
  const onNext = () => handlers.onStep(1);
  const onStopTour = () => handlers.onStopTour();
  stopTour.addEventListener('click', onStopTour);
  back.addEventListener('click', onBack);
  previous.addEventListener('click', onPrevious);
  next.addEventListener('click', onNext);

  return {
    media,
    show(p, position, total) {
      project = p;
      const domain = domains[p.domain];
      const dot = el('i', 'dot');
      dot.style.background = domain.color;
      dot.setAttribute('aria-hidden', 'true');
      meta.replaceChildren(dot, `${domain.label} · ${formatMonth(p.lastCommit)}`);
      title.textContent = p.title;
      one.textContent = p.summary;
      setTab(tab);

      actions.replaceChildren(
        ...(p.demoUrl
          ? [
              external('btn btn-primary', 'Land: open the live demo ↗', p.demoUrl),
              external('btn btn-ghost', 'Source code ↗', p.repoUrl),
            ]
          : [external('btn', 'Read the source ↗', p.repoUrl)]),
      );
      stack.replaceChildren(
        ...p.tech.map((skill) => {
          const item = el('li');
          const link = el('a', 'stk', skill);
          link.href = `#${skillAnchor(skill)}`;
          item.append(link);
          return item;
        }),
      );
      count.textContent = `${position} of ${total}`;

      panel.inert = false;
      panel.classList.add('is-open');
    },
    hide() {
      panel.classList.remove('is-open');
      panel.inert = true;
    },
    focusTitle() {
      title.focus({ preventScroll: true });
    },
    showTour(index, total, dwellMs) {
      tourBar.hidden = false;
      tourLabel.textContent = `Tour · ${index + 1} of ${total}`;
      // Restart the fill animation for this stop.
      fill.classList.remove('is-running');
      void fill.offsetWidth;
      fill.style.animationDuration = `${dwellMs}ms`;
      fill.classList.add('is-running');
    },
    hideTour() {
      tourBar.hidden = true;
      fill.classList.remove('is-running');
    },
    focusStopTour() {
      stopTour.focus({ preventScroll: true });
    },
    dispose() {
      for (const button of Object.values(tabButtons)) {
        button.removeEventListener('click', onTabClick);
        button.removeEventListener('keydown', onTabKey);
      }
      back.removeEventListener('click', onBack);
      stopTour.removeEventListener('click', onStopTour);
      previous.removeEventListener('click', onPrevious);
      next.removeEventListener('click', onNext);
      panel.remove();
    },
  };
}
