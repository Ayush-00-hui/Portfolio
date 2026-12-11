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
  test('red Poke Me on right side, rotary knob keyboard/click/drag, 10 expressions synced, and 5-poke STOP IT BROOO! sequence', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/#robot', { waitUntil: 'domcontentloaded' });
    await skipIntroIfVisible(page);
    await scrollToSection(page, 'robot');

    // Verify Poke Me is red (#DC2626 -> rgb(220, 38, 38)) and on the right side of the robot viewport on desktop
    const layout = await page.evaluate(() => {
      const vp = document.getElementById('robot-viewport')?.getBoundingClientRect();
      const pokeEl = document.getElementById('robot-poke-btn');
      const poke = pokeEl?.getBoundingClientRect();
      const bg = pokeEl ? window.getComputedStyle(pokeEl).backgroundColor : '';
      if (!vp || !poke) return { ok: false, bg };
      return { ok: poke.left >= vp.right - 20, bg, vpRight: vp.right, pokeLeft: poke.left };
    });
    expect(layout.ok, `Poke Me must be to the right of robot viewport on desktop: ${JSON.stringify(layout)}`).toBe(true);
    expect(layout.bg).toBe('rgb(220, 38, 38)');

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
    const detents = page.locator('#robot-knob-mount [data-index], #robot-knob-mount .knob-detent');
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

    await saveReviewScreenshot(page, 'robot-stop-it-brooo-warning.png', true);

    // Warning disappears cleanly and counter resets back to neutral (0)
    await expect(warningAlert).toBeHidden({ timeout: 4500 });
    await expect(slider).toHaveAttribute('aria-valuenow', '0', { timeout: 4000 });

    // Next poke after reset starts back at Poke 1 ("Heyyy!")
    await pokeBtn.click();
    await expect(bubble).toContainText('Heyyy!');
    await expect(slider).toHaveAttribute('aria-valuenow', '1');
  });

  test('inactivity transitions robot to Sleepy and syncs EmotionKnob', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/#who-i-am', { waitUntil: 'load' });
    await skipIntroIfVisible(page);
    await page.waitForTimeout(500);
    await page.evaluate(() => {
      document.getElementById('robot')?.scrollIntoView({ behavior: 'instant', block: 'center' });
    });
    await page.waitForTimeout(400);
    await expect(page.locator('#robot-viewport')).toBeInViewport({ ratio: 0.5 });

    const slider = page.locator('#robot-knob-mount [role="slider"]');
    await page.waitForTimeout(12_000);
    await expect(slider).toHaveAttribute('aria-valuenow', '8', { timeout: 20_000 }); // 8 = Sleepy
  });
});
