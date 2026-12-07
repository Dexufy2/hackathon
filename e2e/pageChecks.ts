import { expect, type Page } from '@playwright/test';

// Shared viewport checks for e2e flows: natural vertical page scrolling is allowed and expected, while horizontal
// overflow is strictly forbidden across every resolution.

interface ScrollBox {
  scrollWidth: number;
  clientWidth: number;
}

/**
 * Fails when either <main> or the document itself overflows horizontally. Checking document.scrollingElement catches
 * fixed-width panels or absolutely positioned children that escape the viewport on any resolution.
 */
export async function expectNoHorizontalOverflow(page: Page): Promise<void> {
  const boxes = await page.evaluate(() => {
    const read = (element: Element | null): ScrollBox | null => {
      if (!element) return null;
      return {
        scrollWidth: element.scrollWidth,
        clientWidth: element.clientWidth,
      };
    };
    return { main: read(document.querySelector('main')), root: read(document.scrollingElement) };
  });
  expect(boxes.main, 'the screen has a <main>').not.toBeNull();
  expect(boxes.main!.scrollWidth, '<main> overflows horizontally').toBeLessThanOrEqual(boxes.main!.clientWidth);

  expect(boxes.root, 'the document has a scrollingElement').not.toBeNull();
  expect(boxes.root!.scrollWidth, 'the document overflows horizontally').toBeLessThanOrEqual(boxes.root!.clientWidth);
}
