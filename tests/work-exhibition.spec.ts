import { test, expect, type Page } from '@playwright/test';
import {
  assertHeaderNotClipped,
  assertNoHorizontalOverflow,
  attachErrorCollectors,
  saveReviewScreenshot,
  scrollToSection,
  skipIntroIfVisible,
} from './helpers';

async function assertSingleActiveChapterIntegrity(page: Page, label: string) {
  const result = await page.evaluate((ctx) => {
    const legacyOverlay = document.querySelectorAll('canvas[data-transition-overlay="true"]').length;
    const section = document.getElementById('selected-work');
    const activeProject = section?.getAttribute('data-active-project') || null;
    const progressText = document.getElementById('work-progress-text')?.textContent?.trim() || '';
    const activeTabs = Array.from(document.querySelectorAll('.work-tab.active')).map((t) =>
      t.getAttribute('data-chapter-target')
    );

    const chapters = ['territory', 'ulpin', 'robot'] as const;
    const visibleChapters: string[] = [];
    const hiddenLeaks: string[] = [];

    for (const id of chapters) {
      const panel = document.getElementById(id);
      if (!panel) continue;
      const st = window.getComputedStyle(panel);
      const isHidden = panel.hidden || st.display === 'none';
      if (!isHidden) {
        visibleChapters.push(id);
      } else {
        const hasInert = panel.hasAttribute('inert');
        const ariaHidden = panel.getAttribute('aria-hidden');
        const controls = Array.from(panel.querySelectorAll('button, input, select, textarea'));
        const enabledControls = controls.filter((c) => !(c as HTMLButtonElement).disabled).length;
        const focusableControls = controls.filter((c) => c.getAttribute('tabindex') !== '-1').length;
        if (!hasInert || ariaHidden !== 'true' || enabledControls > 0 || focusableControls > 0) {
          hiddenLeaks.push(
            `${id}(inert=${hasInert},ariaHidden=${ariaHidden},enabled=${enabledControls},focusable=${focusableControls})`
          );
        }
      }
    }

    // Verify no floating canvas or viewport overlaps the active chapter title or primary control
    const stageVp = document.getElementById('work-stage-viewport');
    const chromeBar = document.querySelector<HTMLElement>('.work-chrome-bar');
    const topBar = document.querySelector<HTMLElement>('.top-bar, .site-nav');
    const activePanel = activeProject ? document.getElementById(activeProject) : null;
    const activeTitle = activePanel?.querySelector<HTMLElement>('.product-title') ?? null;
    const activeCtrl =
      activePanel?.querySelector<HTMLElement>('button:not([disabled]), input:not([disabled])') ?? null;

    let hitTitleOk = false;
    let hitCtrlOk = false;
    let viewportCollision = false;
    let chromeCollision = false;
    let topBarCollision = false;
    let stageBgTransparent = true;

    const vpRect = stageVp?.getBoundingClientRect() ?? null;
    const panelRect = activePanel?.getBoundingClientRect() ?? null;
    const chromeRect = chromeBar?.getBoundingClientRect() ?? null;
    const topRect = topBar?.getBoundingClientRect() ?? null;

    const overlaps = (a: DOMRect | null, b: DOMRect | null) => {
      if (!a || !b) return false;
      return !(a.right <= b.left + 2 || a.left >= b.right - 2 || a.bottom <= b.top + 2 || a.top >= b.bottom - 2);
    };

    if (vpRect && panelRect) {
      viewportCollision = overlaps(vpRect, panelRect);
    }
    if (vpRect && chromeRect) {
      chromeCollision = overlaps(vpRect, chromeRect);
    }
    if (vpRect && topRect) {
      topBarCollision = overlaps(vpRect, topRect);
    }

    if (activeTitle && activePanel) {
      const r = activeTitle.getBoundingClientRect();
      if (r.width > 4 && r.height > 4) {
        const hit = document.elementFromPoint(r.left + Math.min(20, r.width * 0.5), r.top + r.height * 0.5);
        hitTitleOk = !!hit && (activePanel.contains(hit) || hit === activePanel);
      }
    }

    if (activeCtrl && activePanel) {
      const r = activeCtrl.getBoundingClientRect();
      if (r.width > 4 && r.height > 4) {
        const hit = document.elementFromPoint(r.left + r.width * 0.5, r.top + r.height * 0.5);
        hitCtrlOk = !!hit && (activePanel.contains(hit) || hit === activePanel);
      }
    }

    // Ensure #selected-work & wrappers do NOT paint opaque background over #nexus-canvas
    const checkTransparent = (el: Element | null) => {
      if (!el) return true;
      const bg = window.getComputedStyle(el).backgroundColor;
      const match = bg.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
      if (!match) return true;
      const alpha = match[4] !== undefined ? parseFloat(match[4]) : 1;
      return alpha < 0.5;
    };
    stageBgTransparent =
      checkTransparent(section) &&
      checkTransparent(document.querySelector('.work-sticky-frame')) &&
      checkTransparent(document.querySelector('.work-stage-viewport-wrap'));

    const expectedIndex =
      activeProject === 'territory' ? '01 / 03' : activeProject === 'ulpin' ? '02 / 03' : '03 / 03';

    return {
      ctx,
      legacyOverlay,
      activeProject,
      progressText,
      expectedIndex,
      activeTabs,
      visibleChapters,
      hiddenLeaks,
      hitTitleOk,
      hitCtrlOk,
      viewportCollision,
      chromeCollision,
      topBarCollision,
      stageBgTransparent,
      vpWidth: vpRect?.width ?? 0,
      vpHeight: vpRect?.height ?? 0,
    };
  }, label);

  expect(result.legacyOverlay, `[${label}] TransitionOverlay must never exist`).toBe(0);
  expect(result.visibleChapters, `[${label}] Exactly 1 chapter visible`).toHaveLength(1);
  expect(result.visibleChapters[0], `[${label}] Visible chapter matches data-active-project`).toBe(
    result.activeProject
  );
  expect(result.progressText, `[${label}] Progress indicator synced`).toBe(result.expectedIndex);
  expect(result.activeTabs, `[${label}] Exactly 1 active tab`).toEqual([result.activeProject]);
  expect(result.hiddenLeaks, `[${label}] Hidden chapters must be inert/disabled`).toEqual([]);
  expect(result.hitTitleOk, `[${label}] Title must not be occluded by any overlay`).toBe(true);
  expect(result.hitCtrlOk, `[${label}] Active controls must not be occluded`).toBe(true);
  expect(result.viewportCollision, `[${label}] Stage viewport must not overlap chapter controls`).toBe(false);
  expect(result.chromeCollision, `[${label}] Stage viewport must not overlap chrome bar`).toBe(false);
  expect(result.topBarCollision, `[${label}] Stage viewport must not overlap fixed top bar`).toBe(false);
  expect(result.stageBgTransparent, `[${label}] #selected-work must not paint opaque bg over WebGL canvas`).toBe(true);
  expect(result.vpWidth, `[${label}] #work-stage-viewport width`).toBeGreaterThan(280);
  expect(result.vpHeight, `[${label}] #work-stage-viewport height`).toBeGreaterThan(280);

  return result;
}

test.describe('Selected Work sticky exhibition & overlay regression checks', () => {
  test('zero floating overlays across 14 intermediate scroll offsets (Territory -> ULPIN -> Robot) and clean reverse scroll', async ({
    page,
  }) => {
    const { pageErrors } = attachErrorCollectors(page);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/#territory', { waitUntil: 'domcontentloaded' });
    await skipIntroIfVisible(page);
    await page.waitForTimeout(450);

    // Measure exact scroll coordinates for Territory, ULPIN, Robot steps
    const steps = await page.evaluate(() => {
      const s0 = document.querySelector<HTMLElement>('[data-chapter-step="territory"]');
      const s1 = document.querySelector<HTMLElement>('[data-chapter-step="ulpin"]');
      const s2 = document.querySelector<HTMLElement>('[data-chapter-step="robot"]');
      const section = document.getElementById('selected-work');
      if (!s0 || !s1 || !s2 || !section) return null;
      const top0 = s0.getBoundingClientRect().top + window.scrollY;
      const top1 = s1.getBoundingClientRect().top + window.scrollY;
      const top2 = s2.getBoundingClientRect().top + window.scrollY;
      const endY = section.getBoundingClientRect().bottom + window.scrollY - window.innerHeight;
      return { top0, top1, top2, endY };
    });
    expect(steps).not.toBeNull();

    const step0Span = steps!.top1 - steps!.top0;
    const step1Span = steps!.top2 - steps!.top1;
    const robotSpan = Math.max(200, steps!.endY - steps!.top2);

    // 14 explicit scroll offsets: plateaus + dense intermediate transition bands
    const offsets: { label: string; y: number; expectTransition?: string; expectProject?: string }[] = [
      { label: '01-territory-start', y: steps!.top0 + 10, expectProject: 'territory' },
      { label: '02-territory-story-mid', y: steps!.top0 + step0Span * 0.35, expectProject: 'territory' },
      { label: '03-terr-to-ulpin-early', y: steps!.top0 + step0Span * 0.66, expectTransition: 'territory-to-ulpin' },
      { label: '04-terr-to-ulpin-mid1', y: steps!.top0 + step0Span * 0.74, expectTransition: 'territory-to-ulpin' },
      { label: '05-terr-to-ulpin-mid2', y: steps!.top0 + step0Span * 0.82, expectTransition: 'territory-to-ulpin' },
      { label: '06-terr-to-ulpin-late', y: steps!.top0 + step0Span * 0.90, expectTransition: 'territory-to-ulpin' },
      { label: '07-ulpin-settled', y: steps!.top1 + 20, expectProject: 'ulpin' },
      { label: '08-ulpin-story-mid', y: steps!.top1 + step1Span * 0.35, expectProject: 'ulpin' },
      { label: '09-ulpin-to-robot-early', y: steps!.top1 + step1Span * 0.62, expectTransition: 'ulpin-to-robot' },
      { label: '10-ulpin-to-robot-mid1', y: steps!.top1 + step1Span * 0.72, expectTransition: 'ulpin-to-robot' },
      { label: '11-ulpin-to-robot-mid2', y: steps!.top1 + step1Span * 0.82, expectTransition: 'ulpin-to-robot' },
      { label: '12-ulpin-to-robot-late', y: steps!.top1 + step1Span * 0.90, expectTransition: 'ulpin-to-robot' },
      { label: '13-robot-settled', y: steps!.top2 + 20, expectProject: 'robot' },
      { label: '14-robot-mid', y: steps!.top2 + robotSpan * 0.5, expectProject: 'robot' },
    ];

    for (const pt of offsets) {
      await page.evaluate((y) => window.scrollTo({ top: y, behavior: 'instant' as ScrollBehavior }), pt.y);
      await page.waitForTimeout(160);
      const res = await assertSingleActiveChapterIntegrity(page, pt.label);
      if (pt.expectProject) {
        expect(res.activeProject, `[${pt.label}]`).toBe(pt.expectProject);
      }
      if (pt.expectTransition) {
        const transAttr = await page.locator('#selected-work').getAttribute('data-exhibition-transition');
        expect(transAttr, `[${pt.label}] transition attr`).toBe(pt.expectTransition);
      }
      if (pt.label === '04-terr-to-ulpin-mid1') {
        await saveReviewScreenshot(page, 'transition-terr-to-ulpin.png', true);
      }
      if (pt.label === '10-ulpin-to-robot-mid1') {
        await saveReviewScreenshot(page, 'transition-ulpin-to-robot.png', true);
      }
    }

    // Reverse scroll back through ULPIN -> Territory (must revert cleanly!)
    const reverseOffsets = [
      { label: 'rev-ulpin-to-robot', y: steps!.top1 + step1Span * 0.75 },
      { label: 'rev-ulpin', y: steps!.top1 + step1Span * 0.25, expectProject: 'ulpin' },
      { label: 'rev-terr-to-ulpin', y: steps!.top0 + step0Span * 0.75 },
      { label: 'rev-territory', y: steps!.top0 + step0Span * 0.25, expectProject: 'territory' },
    ];
    for (const pt of reverseOffsets) {
      await page.evaluate((y) => window.scrollTo({ top: y, behavior: 'instant' as ScrollBehavior }), pt.y);
      await page.waitForTimeout(180);
      const res = await assertSingleActiveChapterIntegrity(page, pt.label);
      if (pt.expectProject) {
        expect(res.activeProject, `[${pt.label}]`).toBe(pt.expectProject);
      }
    }

    // Fast jump & chapter tab navigation
    await page.locator('.work-tab[data-chapter-target="robot"]').click();
    await page.waitForTimeout(750);
    await expect(page.locator('#selected-work')).toHaveAttribute('data-active-project', 'robot');
    await assertSingleActiveChapterIntegrity(page, 'tab-nav-robot');

    await page.locator('.work-tab[data-chapter-target="ulpin"]').click();
    await page.waitForTimeout(750);
    await expect(page.locator('#selected-work')).toHaveAttribute('data-active-project', 'ulpin');
    await assertSingleActiveChapterIntegrity(page, 'tab-nav-ulpin');

    await page.locator('.work-tab[data-chapter-target="territory"]').click();
    await page.waitForTimeout(750);
    await expect(page.locator('#selected-work')).toHaveAttribute('data-active-project', 'territory');
    await assertSingleActiveChapterIntegrity(page, 'tab-nav-territory');

    // Fast scroll across all sections
    for (const id of ['hero', 'robot', 'territory', 'after-hours', 'ulpin', 'contact', 'hero']) {
      await scrollToSection(page, id);
      await page.waitForTimeout(90);
    }

    await assertHeaderNotClipped(page);
    await expect(page.locator('#nexus-canvas')).toBeVisible();
    expect(pageErrors).toEqual([]);
  });

  test('stacked fallback on mobile (<=900px) shows all 3 chapters with transparent card backgrounds over viewports', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/#territory', { waitUntil: 'domcontentloaded' });
    await skipIntroIfVisible(page);
    await page.waitForTimeout(450);

    await assertNoHorizontalOverflow(page);
    await assertHeaderNotClipped(page);

    for (const id of ['territory', 'ulpin', 'robot'] as const) {
      const panel = page.locator(`#${id}`);
      const mobileVp = page.locator(`#${id}-mobile-viewport`);
      await expect(panel).toBeVisible();
      await expect(mobileVp).toBeVisible();
      const box = await mobileVp.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.width).toBeGreaterThan(250);
      expect(box!.height).toBeGreaterThan(200);

      // Ensure .work-chapter does not paint a semi-opaque background over mobile WebGL viewports
      const bgAlpha = await panel.evaluate((el) => {
        const bg = window.getComputedStyle(el).backgroundColor;
        const m = bg.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
        if (!m) return 0;
        return m[4] !== undefined ? parseFloat(m[4]) : 1;
      });
      expect(bgAlpha, `#${id} mobile .work-chapter background alpha must be < 0.15`).toBeLessThan(0.15);
    }
  });
});
