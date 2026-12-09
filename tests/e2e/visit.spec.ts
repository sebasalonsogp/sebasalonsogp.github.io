import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import {
  asIfGpu,
  hero,
  mediaCounts,
  projectList,
  ready,
  supportsWebGL2,
  visitTitle as title,
} from './helpers';

const panel = (page: Page) => page.locator('.explorer-visit');

test.describe('visits', () => {
  test.beforeEach(async ({ page }) => ready(page));

  test('a planet label opens the visit in place, focused on its title', async ({ page }) => {
    const [first] = await projectList(page);
    await page.locator(`.planet-label[data-project="${first!.id}"]`).click();
    await expect(hero(page)).toHaveAttribute('data-mode', 'visit');
    await expect(title(page)).toHaveText(first!.title);
    await expect(title(page)).toBeFocused();
    await expect(page).toHaveURL((url) => url.pathname === `/projects/${first!.id}/`);
    await expect(page.locator('.explorer-labels')).toHaveClass(/is-hidden/);
  });

  test('clicking a planet visits it', async ({ page }) => {
    const [first] = await projectList(page);
    const label = page.locator(`.planet-label[data-project="${first!.id}"]`);
    await label.hover();
    const ring = (await page.locator('.highlight-ring').boundingBox())!;
    await page.mouse.move(5, 5);
    await page.mouse.click(ring.x + ring.width / 2, ring.y + ring.height / 2);
    await expect(hero(page)).toHaveAttribute('data-mode', 'visit');
    await expect(title(page)).toHaveText(first!.title);
  });

  test('a project row scrolls up and opens the visit', async ({ page }) => {
    const list = await projectList(page);
    const target = list.at(-1)!;
    const row = page.locator(`[data-project-row="${target.id}"]`);
    await row.scrollIntoViewIfNeeded();
    const box = (await row.boundingBox())!;
    await page.mouse.click(box.x + box.width * 0.6, box.y + box.height / 2);
    await expect(hero(page)).toHaveAttribute('data-mode', 'visit');
    await expect(title(page)).toHaveText(target.title);
    await expect(hero(page)).toBeInViewport();
  });

  test('with reduced motion a visit arrives at once, even while the explorer is paused', async ({
    page,
  }) => {
    // Seen on CI: a row click far down the page started the visit while the explorer was
    // paused off screen, and it stayed "flying" waiting for a frame.
    const [first] = await projectList(page);
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await expect(hero(page)).toHaveAttribute('data-explorer', 'paused');
    const mode = await page.evaluate((id) => {
      window.scrollTo = () => {}; // Keep the hero off screen: no frame will be drawn.
      document.querySelector<HTMLElement>(`[data-project-row="${id}"]`)!.click();
      return new Promise<string>((resolve) =>
        setTimeout(() => resolve(document.querySelector<HTMLElement>('#hero')!.dataset.mode!), 50),
      );
    }, first!.id);
    expect(mode).toBe('visit');
  });

  test('tabs switch between the short version and the engineering log', async ({ page }) => {
    await page.locator('.planet-label').first().click();
    const brief = page.getByRole('tab', { name: 'The short version' });
    const log = page.getByRole('tab', { name: 'Engineering log' });
    await expect(brief).toHaveAttribute('aria-selected', 'true');
    const briefText = await page.getByRole('tabpanel').textContent();
    await brief.focus();
    await page.keyboard.press('ArrowRight');
    await expect(log).toBeFocused();
    await expect(log).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('tabpanel')).not.toHaveText(briefText!);
    await brief.click();
    await expect(page.getByRole('tabpanel')).toHaveText(briefText!);
  });

  test('previous and next hop between worlds and wrap around', async ({ page }) => {
    const list = await projectList(page);
    await page.locator(`.planet-label[data-project="${list[0]!.id}"]`).click();
    await expect(panel(page).locator('.count')).toHaveText(`1 of ${list.length}`);
    await page.getByRole('button', { name: 'Next world →' }).click();
    await expect(title(page)).toHaveText(list[1]!.title);
    await page.getByRole('button', { name: '← Previous' }).click();
    await page.getByRole('button', { name: '← Previous' }).click();
    await expect(title(page)).toHaveText(list.at(-1)!.title);
    await expect(panel(page).locator('.count')).toHaveText(`${list.length} of ${list.length}`);
  });

  test('Escape and the back button return to the system and restore focus', async ({ page }) => {
    const label = page.locator('.planet-label').first();
    await label.focus();
    await page.keyboard.press('Enter');
    await expect(hero(page)).toHaveAttribute('data-mode', 'visit');
    await page.keyboard.press('Escape');
    await expect(hero(page)).toHaveAttribute('data-mode', 'explore');
    await expect(label).toBeFocused();
    await expect(panel(page)).not.toHaveClass(/is-open/);

    await label.click();
    await page.getByRole('button', { name: /Back to the system/ }).click();
    await expect(hero(page)).toHaveAttribute('data-mode', 'explore');
    await expect(label).toBeFocused();
  });

  test('the closed panel is inert and the open one has no axe violations', async ({ page }) => {
    expect(await panel(page).evaluate((el) => (el as HTMLElement).inert)).toBe(true);
    await page.locator('.planet-label').first().click();
    expect(await panel(page).evaluate((el) => (el as HTMLElement).inert)).toBe(false);
    const { violations } = await new AxeBuilder({ page })
      .include('.explorer-visit')
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(violations).toEqual([]);
  });
});

test.describe('visits with motion', () => {
  test('the camera flies, then arrives (explore → flying → visit → returning → explore)', async ({
    page,
  }) => {
    await asIfGpu(page);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    test.skip(!(await supportsWebGL2(page)), 'No WebGL2 in this browser');
    await expect(hero(page)).toHaveAttribute('data-explorer', 'running', { timeout: 10_000 });
    // Orbiting labels never hold still for a pointer click; the keyboard opens the visit too.
    await page.locator('.planet-label').first().focus();
    await page.keyboard.press('Enter');
    await expect(hero(page)).toHaveAttribute('data-mode', 'flying');
    await expect(hero(page)).toHaveAttribute('data-mode', 'visit', { timeout: 5_000 });
    await page.keyboard.press('Escape');
    await expect(hero(page)).toHaveAttribute('data-mode', 'returning');
    await expect(hero(page)).toHaveAttribute('data-mode', 'explore', { timeout: 5_000 });
  });
});

test.describe('landing previews', () => {
  test.beforeEach(async ({ page }) => ready(page));

  test('a project with media lands beside a preview screen with dots', async ({ page }) => {
    const target = (await mediaCounts(page)).find((p) => p.media > 1);
    test.skip(!target, 'No project with several media items');
    await page.locator(`.planet-label[data-project="${target!.id}"]`).click();
    await expect(hero(page)).toHaveClass(/has-landing/);
    await expect(page.locator('.landing')).toBeVisible();
    const dots = page.locator('.ld-dot');
    await expect(dots).toHaveCount(target!.media);
    await expect(dots.first()).toHaveAttribute('aria-pressed', 'true');
    const firstCaption = await page.locator('.ld-cap').textContent();
    await dots.nth(1).click();
    await expect(dots.nth(1)).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.ld-cap')).not.toHaveText(firstCaption!);
  });

  test('the panel and the preview share one bottom edge', async ({ page }) => {
    const target = (await mediaCounts(page)).find((p) => p.media > 0);
    test.skip(!target, 'No project with media');
    await page.locator(`.planet-label[data-project="${target!.id}"]`).click();
    await expect(page.locator('.explorer-visit')).toHaveClass(/is-open/);
    // Once the panel's entrance (a sideways slide) has settled.
    await expect
      .poll(() =>
        page.evaluate(() => {
          const bottom = (s: string) => document.querySelector(s)!.getBoundingClientRect().bottom;
          return Math.round(Math.abs(bottom('.explorer-visit') - bottom('.ld-screen')));
        }),
      )
      .toBeLessThanOrEqual(1);
  });

  test('the lightbox browses previews and Escape closes it before the visit', async ({ page }) => {
    const target = (await mediaCounts(page)).find((p) => p.media > 1);
    test.skip(!target, 'No project with several media items');
    await page.locator(`.planet-label[data-project="${target!.id}"]`).click();
    await page.locator('.ld-dot').nth(1).click();
    const screen = page.locator('.ld-screen');
    await screen.click();
    const dialog = page.locator('dialog.lb');
    await expect(dialog).toHaveAttribute('open', '');
    await expect(page.getByRole('button', { name: /Close/ })).toBeFocused();
    await expect(page.locator('.lb-cap')).toContainText(`2 of ${target!.media}`);
    await expect
      .poll(() =>
        page.evaluate(
          () => document.querySelector<HTMLImageElement>('.lb-stage img')?.naturalWidth ?? 0,
        ),
      )
      .toBeGreaterThan(0);
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('.lb-cap')).toContainText(`3 of ${target!.media}`);

    await page.keyboard.press('Escape');
    await expect(dialog).not.toHaveAttribute('open', '');
    await expect(hero(page)).toHaveAttribute('data-mode', 'visit');
    await expect(screen).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(hero(page)).toHaveAttribute('data-mode', 'explore');
  });

  test('a project without media has no landing screen', async ({ page }) => {
    const target = (await mediaCounts(page)).find((p) => p.media === 0);
    test.skip(!target, 'Every project has media');
    await page.locator(`.planet-label[data-project="${target!.id}"]`).click();
    await expect(hero(page)).toHaveAttribute('data-mode', 'visit');
    await expect(hero(page)).not.toHaveClass(/has-landing/);
    await expect(page.locator('.landing')).toBeHidden();
  });

  test('video stays on its poster with reduced motion', async ({ page }) => {
    const id = await page.evaluate(
      () =>
        (
          JSON.parse(document.querySelector('script[data-explorer-system]')!.textContent!) as {
            projects: { id: string; media: { type: string }[] }[];
          }
        ).projects.find((p) => p.media[0]?.type === 'video')?.id,
    );
    test.skip(!id, 'No project opens on a video');
    await page.locator(`.planet-label[data-project="${id}"]`).click();
    const video = page.locator('.ld-media video');
    await expect(video).toHaveAttribute('poster', /\S/);
    expect(await video.evaluate((v: HTMLVideoElement) => v.paused && !v.autoplay)).toBe(true);
  });

  test('phones show the preview inside the panel', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await expect(hero(page)).toHaveAttribute('data-explorer', 'static', { timeout: 10_000 });
    const target = (await mediaCounts(page)).find((p) => p.media > 0);
    test.skip(!target, 'No project with media');
    await page.locator(`.planet-label[data-project="${target!.id}"]`).click();
    await expect(page.locator('.landing')).toBeHidden();
    const preview = page.locator('.explorer-visit .v-media');
    await expect(preview).toBeVisible();
    await preview.click();
    await expect(page.locator('dialog.lb')).toHaveAttribute('open', '');
  });

  test('on phones nothing in the panel overlaps, so the preview never covers Land', async ({
    page,
  }) => {
    // The sheet's height is capped; its rows once shrank under the 16:10 preview, which then
    // spilled over the Land button (and caught its taps at 430 px).
    for (const [width, height] of [
      [390, 844],
      [430, 932],
    ] as const) {
      await page.setViewportSize({ width, height });
      await page.goto('/');
      await expect(hero(page)).toHaveAttribute('data-explorer', 'static', { timeout: 10_000 });
      for (const { id } of (await mediaCounts(page)).filter((p) => p.media > 0)) {
        await page.locator(`.planet-label[data-project="${id}"]`).click();
        await expect(page.locator('.explorer-visit .v-media')).toBeVisible();
        const boxes = await page.locator('.explorer-visit > :not([hidden])').evaluateAll((els) =>
          els
            .map((el) => el.getBoundingClientRect())
            .filter((r) => r.height > 0)
            .map(({ top, bottom }) => ({ top, bottom })),
        );
        for (let i = 1; i < boxes.length; i++) {
          expect(boxes[i]!.top, `${id} at ${width} px, item ${i}`).toBeGreaterThanOrEqual(
            boxes[i - 1]!.bottom - 0.5,
          );
        }
        await page.keyboard.press('Escape');
        await expect(page.locator('.explorer-visit')).not.toHaveClass(/is-open/);
      }
    }
  });
});

test.describe('routes and history', () => {
  test.beforeEach(async ({ page }) => ready(page));

  const path = (page: Page) => new URL(page.url()).pathname;

  test('a visit has its own URL and title; Back returns and Forward revisits', async ({ page }) => {
    const [first] = await projectList(page);
    const homeTitle = await page.title();
    await page.locator(`.planet-label[data-project="${first!.id}"]`).click();
    await expect(page).toHaveURL((url) => url.pathname === `/projects/${first!.id}/`);
    await expect(page).toHaveTitle(new RegExp(`^${first!.title} — `));
    await expect(page.locator(`[data-project-row="${first!.id}"] a`)).toHaveAttribute(
      'aria-current',
      'page',
    );

    await page.goBack();
    await expect(hero(page)).toHaveAttribute('data-mode', 'explore');
    expect(path(page)).toBe('/');
    await expect(page).toHaveTitle(homeTitle);
    await page.goForward();
    await expect(hero(page)).toHaveAttribute('data-mode', 'visit');
    await expect(title(page)).toHaveText(first!.title);
  });

  test('leaving a visit opened from home steps back instead of adding history', async ({
    page,
  }) => {
    const length = await page.evaluate(() => history.length);
    await page.locator('.planet-label').first().click();
    await page.keyboard.press('Escape');
    await expect(hero(page)).toHaveAttribute('data-mode', 'explore');
    await expect.poll(() => path(page)).toBe('/');
    // One entry for the visit, none for returning.
    expect(await page.evaluate(() => history.length)).toBe(length + 1);
  });

  test('previous / next replace the visit in history', async ({ page }) => {
    const list = await projectList(page);
    await page.locator(`.planet-label[data-project="${list[0]!.id}"]`).click();
    await page.getByRole('button', { name: 'Next world →' }).click();
    await expect(page).toHaveURL((url) => url.pathname === `/projects/${list[1]!.id}/`);
    await page.goBack();
    await expect(hero(page)).toHaveAttribute('data-mode', 'explore');
    expect(path(page)).toBe('/');
  });

  test('a project URL loaded directly opens that visit in the explorer', async ({ page }) => {
    const [first] = await projectList(page);
    await page.goto(`/projects/${first!.id}/`, { waitUntil: 'domcontentloaded' });
    await expect(hero(page)).toHaveAttribute('data-mode', 'visit', { timeout: 15_000 });
    await expect(title(page)).toHaveText(first!.title);
    // The static copy steps aside and focus is not moved on page load.
    await expect(page.locator('.visit-wrap')).toBeHidden();
    expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true);

    await page.keyboard.press('Escape');
    await expect(hero(page)).toHaveAttribute('data-mode', 'explore');
    expect(path(page)).toBe('/');
    await expect(page.locator('.intro')).toBeVisible();
    await expect(page.locator('.planet-label').first()).toBeVisible();
  });
});

test.describe('tour', () => {
  test.beforeEach(async ({ page }) => ready(page));

  /** Tour stops from the embedded data, with their titles. */
  const tourStops = (page: Page) =>
    page.evaluate(() => {
      const data = JSON.parse(
        document.querySelector('script[data-explorer-system]')!.textContent!,
      ) as {
        tour: string[];
        projects: { id: string; title: string }[];
      };
      return data.tour.map((id) => ({ id, title: data.projects.find((p) => p.id === id)!.title }));
    });

  test('visits the tour stops in order, then stops on any interaction', async ({ page }) => {
    test.slow();
    const stops = await tourStops(page);
    test.skip(stops.length < 2, 'Fewer than two tour stops');
    await page.getByRole('button', { name: 'Take the 60-second tour' }).click();
    await expect(title(page)).toHaveText(stops[0]!.title);
    await expect(page.locator('.tour-label')).toHaveText(`Tour · 1 of ${stops.length}`);
    await expect(page.getByRole('button', { name: 'Stop tour' })).toBeFocused();
    const length = await page.evaluate(() => history.length);

    // Reduced motion: 6.5 s per stop.
    await expect(title(page)).toHaveText(stops[1]!.title, { timeout: 9_000 });
    await expect(page).toHaveURL((url) => url.pathname === `/projects/${stops[1]!.id}/`);
    expect(await page.evaluate(() => history.length)).toBe(length);

    await page.getByRole('button', { name: 'Next world →' }).click();
    await expect(page.locator('.tourbar')).toBeHidden();
    const after = await title(page).textContent();
    await page.waitForTimeout(7_000);
    await expect(title(page)).toHaveText(after!);
  });

  test('Stop tour ends it and moves focus to the project title', async ({ page }) => {
    const stops = await tourStops(page);
    test.skip(stops.length === 0, 'No tour');
    await page.getByRole('button', { name: 'Take the 60-second tour' }).click();
    await page.getByRole('button', { name: 'Stop tour' }).click();
    await expect(page.locator('.tourbar')).toBeHidden();
    await expect(title(page)).toBeFocused();
    await expect(hero(page)).toHaveAttribute('data-mode', 'visit');
  });
});
