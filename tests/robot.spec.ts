import { test, expect } from '@playwright/test';
import { saveReviewScreenshot, scrollToSection, skipIntroIfVisible } from './helpers';

const EMOTIONS = [
  'Neutral',
  'Happy',
  'Excited',
  'Curious',
  'Surprised',
  'Confused',
  'Angry',
  'Sad',
  'Sleepy',
  'Love',
];

test.describe('Companion Robot & Rotary EmotionKnob', () => {
  test('red Poke Me contrast & non-overlapping placement, rotary knob keyboard/click/drag, 10 expressions synced, 5-poke warning + cooldown', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/#robot', { waitUntil: 'domcontentloaded' });
    await skipIntroIfVisible(page);
    await scrollToSection(page, 'robot');

    // Verify status pill reads UPCOMING PROJECT — IN PROGRESS
    await expect(page.locator('#robot .status-pill')).toContainText('UPCOMING PROJECT — IN PROGRESS');

    // Verify Poke Me is red (#DC2626 -> rgb(220, 38, 38)), white text, above knob, and does NOT overlap #work-stage-viewport
    const layout = await page.evaluate(() => {
      const vp = document.getElementById('work-stage-viewport')?.getBoundingClientRect();
      const pokeEl = document.getElementById('robot-poke-btn');
      const knobEl = document.getElementById('robot-knob-mount');
      const poke = pokeEl?.getBoundingClientRect();
      const knob = knobEl?.getBoundingClientRect();
      const st = pokeEl ? window.getComputedStyle(pokeEl) : null;
      if (!vp || !poke || !knob || !st) return { ok: false, reason: 'missing elements' };
      const noOverlapVp = poke.right <= vp.left + 2 || poke.left >= vp.right - 2;
      const aboveKnob = poke.bottom <= knob.top + 4;
      return {
        ok: noOverlapVp && aboveKnob,
        noOverlapVp,
        aboveKnob,
        bg: st.backgroundColor,
        color: st.color,
        pokeRect: { left: poke.left, right: poke.right, top: poke.top, bottom: poke.bottom },
        vpLeft: vp.left,
      };
    });
    expect(layout.ok, `Poke Me placement invalid: ${JSON.stringify(layout)}`).toBe(true);
    expect(layout.bg).toBe('rgb(220, 38, 38)');
    expect(layout.color).toBe('rgb(255, 255, 255)');

    const slider = page.locator('#robot-knob-mount [role="slider"]');
    await expect(slider).toBeVisible();
    await expect(slider).toHaveAttribute('aria-valuemin', '0');
    await expect(slider).toHaveAttribute('aria-valuemax', '9');

    // Keyboard navigation through all 10 emotions
    await slider.focus();
    await page.keyboard.press('Home');
    await expect(slider).toHaveAttribute('aria-valuenow', '0');
    for (let i = 0; i < EMOTIONS.length; i++) {
      await expect(slider).toHaveAttribute('aria-valuenow', String(i));
      const labelText = await page.locator('#robot-knob-mount').textContent();
      expect(labelText?.toLowerCase()).toContain(EMOTIONS[i].toLowerCase());
      if (i < EMOTIONS.length - 1) {
        await page.keyboard.press('ArrowRight');
      }
    }

    // Click a detent directly
    const detents = page.locator('#robot-knob-mount [data-index], #robot-knob-mount .emotion-knob-detent');
    if ((await detents.count()) >= 5) {
      await detents.nth(4).click();
      await expect(slider).toHaveAttribute('aria-valuenow', '4');
    }

    // Pointer drag on knob dial
    const knobBox = await slider.boundingBox();
    if (knobBox) {
      const cx = knobBox.x + knobBox.width / 2;
      const cy = knobBox.y + knobBox.height / 2;
      await page.mouse.move(cx + 30, cy);
      await page.mouse.down();
      await page.mouse.move(cx, cy + 35, { steps: 6 });
      await page.mouse.up();
    }

    // 5-poke escalation sequence
    const pokeBtn = page.locator('#robot-poke-btn');
    const bubble = page.locator('#robot-bubble');
    const warningAlert = page.locator('[role="alert"]:has-text("STOP IT BROOO!")');

    // Poke 1 -> Happy (1), "Heyyy!"
    await pokeBtn.click();
    await expect(bubble).toContainText('Heyyy!');
    await expect(slider).toHaveAttribute('aria-valuenow', '1');
    await expect(warningAlert).toBeHidden();

    // Poke 2 -> Excited (2), "You again?"
    await pokeBtn.click();
    await expect(bubble).toContainText('You again?');
    await expect(slider).toHaveAttribute('aria-valuenow', '2');
    await expect(warningAlert).toBeHidden();

    // Poke 3 -> Confused (5), "Bro, seriously?"
    await pokeBtn.click();
    await expect(bubble).toContainText('Bro, seriously?');
    await expect(slider).toHaveAttribute('aria-valuenow', '5');
    await expect(warningAlert).toBeHidden();

    // Poke 4 -> Angry (6), "I'm warning you..."
    await pokeBtn.click();
    await expect(bubble).toContainText("I'm warning you...");
    await expect(slider).toHaveAttribute('aria-valuenow', '6');
    await expect(warningAlert).toBeHidden();

    // Poke 5 -> Angry (6), "STOP IT BROOO!" + ~2s fullscreen red warning overlay
    await pokeBtn.click();
    await expect(bubble).toContainText('STOP IT BROOO!');
    await expect(warningAlert).toBeVisible({ timeout: 2000 });
    await expect(warningAlert).toContainText('PERSONAL SPACE VIOLATION DETECTED.');
    const pointerEvents = await warningAlert.evaluate((el) => window.getComputedStyle(el).pointerEvents);
    expect(pointerEvents).toBe('none');

    // Verify solid card background (no bleed-through)
    const cardAlpha = await warningAlert.locator('.robot-warning-card').evaluate((el) => {
      const m = window.getComputedStyle(el).backgroundColor.match(/rgba?\([^,]+,[^,]+,[^,]+(?:,\s*([\d.]+))?\)/);
      return m && m[1] !== undefined ? parseFloat(m[1]) : 1;
    });
    expect(cardAlpha).toBeGreaterThanOrEqual(0.95);

    await saveReviewScreenshot(page, 'robot-stop-it-brooo-warning.png', true);

    // Cooldown verification: clicking Poke Me while warning is active MUST NOT skip straight to Heyyy!
    await pokeBtn.click();
    await expect(bubble).toContainText('STOP IT BROOO!');

    // Warning disappears cleanly and counter resets back to neutral (0)
    await expect(warningAlert).toBeHidden({ timeout: 4500 });
    await expect(slider).toHaveAttribute('aria-valuenow', '0', { timeout: 4000 });

    // Next poke after cooldown & reset starts back at Poke 1 ("Heyyy!")
    await pokeBtn.click();
    await expect(bubble).toContainText('Heyyy!');
    await expect(slider).toHaveAttribute('aria-valuenow', '1');
  });

  test('inactivity transitions robot to Sleepy and syncs EmotionKnob', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/#robot', { waitUntil: 'load' });
    await skipIntroIfVisible(page);
    await scrollToSection(page, 'robot');
    await expect(page.locator('#work-stage-viewport')).toBeInViewport({ ratio: 0.4 });

    const slider = page.locator('#robot-knob-mount [role="slider"]');
    await page.waitForTimeout(12_000);
    await expect(slider).toHaveAttribute('aria-valuenow', '8', { timeout: 20_000 }); // 8 = Sleepy
  });
});
