import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { HumanTransformation } from './HumanTransformation';
import { barriers, people } from './humanTransformationContent';
import { buildScene, SCENE_WIDTH, sceneHeight } from './humanTransformationScene';

describe('Human transformation scene', () => {
  it('stands nine people in one row, with the barriers first, fourth and seventh as the reference places them', () => {
    const scene = buildScene(300);
    expect(scene.people).toHaveLength(9);
    expect(scene.people.map((person) => person.x)).toEqual([45, 131, 217, 303, 389, 475, 561, 647, 733]);
    expect(scene.people.filter((person) => person.barrier).map((person) => person.index)).toEqual([0, 3, 6]);
    expect(new Set(people.flatMap((person) => (person.barrier ? [person.barrier] : [])))).toEqual(new Set(Object.keys(barriers)));
  });

  it('points the callout nearest the resting divider away from it, so no label meets the divider at rest', () => {
    const markers = buildScene(300).people.flatMap((person) => (person.marker ? [person.marker] : []));
    expect(markers.map((marker) => marker.toward)).toEqual([1, -1, 1]);
    expect(markers[1]!.dot.x).toBeLessThan(SCENE_WIDTH / 2 - 100);
  });

  it('keeps every person, marker and particle inside the stage at the shapes the desktop sizes produce', () => {
    for (const height of [sceneHeight(1002, 318), sceneHeight(1050, 418), 236, 560]) {
      const scene = buildScene(height);
      for (const person of scene.people) {
        expect(person.x).toBeGreaterThan(0);
        expect(person.x).toBeLessThan(SCENE_WIDTH);
        expect(person.y).toBeLessThan(height);
        if (person.marker) {
          const { dot } = person.marker;
          expect(dot.y).toBeGreaterThan(30);
          // The corner labels hold the top of each end of the stage; callouts there stay below them.
          if (dot.x < 170 || dot.x > SCENE_WIDTH - 170) expect(dot.y).toBeGreaterThan(50);
          expect(dot.x).toBeLessThan(SCENE_WIDTH - 60);
        }
      }
      for (const particle of scene.particles) {
        expect(particle.x).toBeGreaterThanOrEqual(0);
        expect(particle.x).toBeLessThanOrEqual(SCENE_WIDTH);
        expect(particle.y).toBeGreaterThan(0);
        expect(particle.y).toBeLessThan(height);
      }
    }
  });

  it('is the same landscape on every visit', () => {
    expect(buildScene(300)).toEqual(buildScene(300));
  });
});

describe('HumanTransformation', () => {
  it('names the page, keeps the reference wording and says the change is illustrative', () => {
    render(<HumanTransformation />);
    expect(screen.getByRole('heading', { level: 2, name: 'From intelligence to impact.' })).toHaveAttribute('id', 'showcase-chapter');
    expect(screen.getByText('03 / Human impact')).toBeInTheDocument();
    expect(screen.getByText('Real data. Advanced AI. Better outcomes for the people who matter.')).toBeInTheDocument();
    expect(screen.getAllByText(/Illustrative potential impact\. Not measured real-world outcomes\./).length).toBeGreaterThan(0);
    for (const line of ['Who needs help.', 'What stands in their way.', 'Policies that work for people.']) {
      expect(screen.getByText(line)).toBeInTheDocument();
    }
  });

  it('moves the divider from the keyboard as a slider, without handing arrow keys to the page navigation', async () => {
    const user = userEvent.setup();
    const pageKeys = vi.fn();
    render(<div onKeyDown={pageKeys}><HumanTransformation /></div>);
    const divider = screen.getByRole('slider', { name: 'Compare after and before policy refinement' });
    expect(divider).toHaveAttribute('aria-valuenow', '50');
    expect(divider).toHaveAttribute('aria-valuetext', 'Divider at 50%. After policy refinement: older resident and working mother. Before: wheelchair user.');

    divider.focus();
    await user.keyboard('{ArrowRight}');
    expect(divider).toHaveAttribute('aria-valuenow', '52');
    await user.keyboard('{PageDown}');
    expect(divider).toHaveAttribute('aria-valuenow', '42');
    await user.keyboard('{End}');
    expect(divider).toHaveAttribute('aria-valuenow', '100');
    expect(divider.getAttribute('aria-valuetext')).toContain('After policy refinement: older resident, working mother and wheelchair user.');
    await user.keyboard('{Home}');
    expect(divider).toHaveAttribute('aria-valuenow', '0');
    expect(divider.getAttribute('aria-valuetext')).toContain('After policy refinement: no one marked.');
    expect(pageKeys).not.toHaveBeenCalled();

    fireEvent.keyDown(divider, { key: 'Tab' });
    expect(pageKeys).toHaveBeenCalledTimes(1);
  });

  it('shows what a marker says only on the side its person stands on, so no label contradicts its figure', async () => {
    const user = userEvent.setup();
    const { container } = render(<HumanTransformation />);
    const words = (side: string) => [...container.querySelectorAll(`.ht-layer-${side} .ht-mark-label`)].map((label) => label.textContent);
    expect(words('after')).toEqual([barriers.digital.after, barriers.documents.after]);
    expect(words('before')).toEqual([barriers.access.before]);

    screen.getByRole('slider').focus();
    await user.keyboard('{End}');
    expect(words('after')).toEqual([barriers.digital.after, barriers.documents.after, barriers.access.after]);
    expect(words('before')).toEqual([]);
  });

  it('describes every barrier and its change for screen readers', () => {
    render(<HumanTransformation />);
    const divider = screen.getByRole('slider');
    const description = document.getElementById(divider.getAttribute('aria-describedby')!);
    expect(description).toHaveTextContent('after policy refinement: More inclusive policies.');
    expect(description).toHaveTextContent('before policy refinement: Unseen barriers.');
    for (const barrier of Object.values(barriers)) {
      expect(description).toHaveTextContent(`Before: ${barrier.before}. After: ${barrier.after}.`);
    }
  });
});
