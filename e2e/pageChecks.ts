import { expect, type Page } from '@playwright/test';

// Shared viewport checks for e2e flows: every screen fills one viewport, and only panel bodies may scroll.

interface ScrollBox {
  scrollHeight: number;
  clientHeight: number;
  scrollWidth: number;
  clientWidth: number;
  scrollTop: number;
}

/**
 * Fails when either <main> or the document itself scrolls: only panel bodies may. Checking document.scrollingElement
 * catches absolutely positioned children (such as sr-only spans) that escape an unpositioned scrolling panel.
 */
export async function expectNoPageScroll(page: Page): Promise<void> {
  const boxes = await page.evaluate(() => {
    const read = (element: Element | null): ScrollBox | null => {
      if (!element) return null;
      return {
        scrollHeight: element.scrollHeight,
        clientHeight: element.clientHeight,
        scrollWidth: element.scrollWidth,
        clientWidth: element.clientWidth,
        scrollTop: element.scrollTop,
      };
    };
    return { main: read(document.querySelector('main')), root: read(document.scrollingElement) };
  });
  expect(boxes.main, 'the screen has a <main>').not.toBeNull();
  expect(boxes.main!.scrollHeight, '<main> scrolls up and down').toBeLessThanOrEqual(boxes.main!.clientHeight);
  expect(boxes.main!.scrollWidth, '<main> scrolls sideways').toBeLessThanOrEqual(boxes.main!.clientWidth);
  expect(boxes.main!.scrollTop, '<main> was scrolled').toBe(0);

  expect(boxes.root, 'the document has a scrollingElement').not.toBeNull();
  expect(boxes.root!.scrollHeight, 'the document scrolls up and down').toBeLessThanOrEqual(boxes.root!.clientHeight);
  expect(boxes.root!.scrollWidth, 'the document scrolls sideways').toBeLessThanOrEqual(boxes.root!.clientWidth);
  expect(boxes.root!.scrollTop, 'the document was scrolled').toBe(0);
}
