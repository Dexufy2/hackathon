import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { IntelligenceAtlas } from './IntelligenceAtlas';
import { EDGE_CASES, EDGE_CASES_PER_ROUND, JUDGE_LIMIT, SEEDED_CITIZENS, SIMULATION_BATCH, steps } from './intelligenceAtlasContent';
import { buildScene, cameraFor } from './intelligenceAtlasScene';

describe('Intelligence Atlas scene', () => {
  const scene = buildScene(1100, 480, 130);

  it('draws round 1 as 100 citizens in ten batches of ten, and rounds 2 and 3 as twelve edge cases each', () => {
    expect(SEEDED_CITIZENS).toBe(100);
    expect(EDGE_CASES).toBe(24);
    expect(scene.citizens.points).toHaveLength(SEEDED_CITIZENS);
    const perBatch = new Map<number, number>();
    for (const point of scene.citizens.points) perBatch.set(point.batch, (perBatch.get(point.batch) ?? 0) + 1);
    expect([...perBatch.values()]).toEqual(Array(SEEDED_CITIZENS / SIMULATION_BATCH).fill(SIMULATION_BATCH));
    expect(scene.edges.points.filter((point) => point.round === 2)).toHaveLength(EDGE_CASES_PER_ROUND);
    expect(scene.edges.points.filter((point) => point.round === 3)).toHaveLength(EDGE_CASES_PER_ROUND);
    expect(scene.unclear).toHaveLength(JUDGE_LIMIT);
  });

  it('keeps the landscape between the header and the foot, in the reference order from left to right', () => {
    for (const [width, height, header] of [[1105, 496, 136], [1044, 400, 120], [700, 380, 160]]) {
      const stage = buildScene(width!, height!, header);
      for (const point of [...stage.citizens.points, ...stage.edges.points]) {
        expect(point.x).toBeGreaterThan(0);
        expect(point.x).toBeLessThan(stage.width);
        expect(point.y).toBeGreaterThan(stage.viewTop);
        expect(point.y).toBeLessThan(stage.viewBottom);
      }
      expect(stage.labelY).toBeLessThan(stage.height);
      expect(stage.inputs.x + stage.inputs.width).toBeLessThan(stage.citizens.x - stage.citizens.rx);
      expect(stage.citizens.x + stage.citizens.rx).toBeLessThan(stage.edges.x - stage.edges.rx);
      expect(stage.edges.x + stage.edges.rx).toBeLessThan(stage.findings.x);
      expect(stage.findings.x + stage.findings.width).toBeLessThan(stage.width);
    }
  });

  it('is the same landscape on every visit', () => {
    expect(buildScene(1100, 480, 130).citizens.points).toEqual(scene.citizens.points);
  });

  it('never moves the camera past the stage edge, and leaves the overview unscaled', () => {
    expect(cameraFor(scene, 'all')).toEqual({ x: 0, y: 0, scale: 1 });
    for (const focus of ['inputs', 'citizens', 'edges', 'findings'] as const) {
      const camera = cameraFor(scene, focus);
      expect(camera.scale).toBeGreaterThanOrEqual(1);
      expect(camera.x).toBeLessThanOrEqual(0);
      expect(camera.x).toBeGreaterThanOrEqual(scene.width - scene.width * camera.scale - .1);
    }
  });
});

describe('IntelligenceAtlas', () => {
  it('names the page and the platform, and says it is a demonstration', () => {
    render(<IntelligenceAtlas />);
    expect(screen.getByRole('heading', { level: 2, name: 'Intelligence, multiplied.' })).toHaveAttribute('id', 'showcase-chapter');
    expect(screen.getByText('amazon bedrock')).toBeInTheDocument();
    expect(screen.getByText(/Architecture demonstration · no live model calls/)).toBeInTheDocument();
  });

  it('renders exactly 100 citizens and 24 edge cases in the landscape', () => {
    const { container } = render(<IntelligenceAtlas />);
    expect(container.querySelectorAll('.atlas-citizen')).toHaveLength(100);
    expect(container.querySelectorAll('.atlas-edge')).toHaveLength(24);
  });

  it('keeps the reference headings and says under each what the figure counts', () => {
    render(<IntelligenceAtlas />);
    expect(screen.getByRole('button', { name: '100 AI Swarm: seeded citizens, round 1' })).toHaveAccessibleDescription('Explore possibilities.');
    expect(screen.getByRole('button', { name: '24 Intelligent AI: up to 12 edge cases a round' })).toHaveAccessibleDescription('Investigate deeply.');
    expect(screen.getByText('Discover blind spots.')).toBeInTheDocument();
    expect(screen.getByText('Identify potential unintended consequences.')).toBeInTheDocument();
  });

  it('renders every figure in the platform sans, never the app face’s slashed zero, in every view', async () => {
    const user = userEvent.setup();
    const { container } = render(<IntelligenceAtlas />);
    const check = () => {
      const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (!/\d/.test(node.textContent ?? '')) continue;
        expect(node.parentElement?.closest('.atlas-digits, .atlas-figure, .sr-only'), node.textContent ?? '').not.toBeNull();
      }
    };
    check();
    for (const name of [/^100 AI Swarm/, /^24 Intelligent AI/]) {
      await user.click(screen.getByRole('button', { name }));
      check();
    }
    await user.click(screen.getByRole('button', { name: /Show all/ }));
    await user.click(screen.getByRole('button', { name: /Step through the run/ }));
    for (let index = 0; index < steps.length; index += 1) {
      check();
      await user.click(screen.getByRole('button', { name: 'Next step' }));
    }
  });

  it('explores a layer, explains its purpose, and returns to the overview when chosen again', async () => {
    const user = userEvent.setup();
    render(<IntelligenceAtlas />);
    const swarm = screen.getByRole('button', { name: /^100 AI Swarm/ });

    await user.click(swarm);
    expect(swarm).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('Cover the population.')).toBeInTheDocument();
    expect(screen.getByText(/citizens seeded from OpenDOSM/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^24 Intelligent AI/ }));
    expect(swarm).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByText(/edge cases each from Claude Sonnet/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^24 Intelligent AI/ }));
    expect(screen.getByText('Discover blind spots.')).toBeInTheDocument();
  });

  it('steps through the run from the policy to the findings, and Escape returns to the overview', async () => {
    const user = userEvent.setup();
    render(<IntelligenceAtlas />);
    screen.getByRole('button', { name: /Step through the run/ }).focus();
    await user.keyboard('{Enter}');
    expect(screen.getByText(`Step 1 of ${steps.length}:`)).toBeInTheDocument();
    expect(screen.getByText('Read the policy')).toBeInTheDocument();
    const next = screen.getByRole('button', { name: 'Next step' });
    expect(next).toHaveFocus();

    await user.click(next);
    expect(document.querySelector('.atlas-purpose-title')).toHaveTextContent('Step 2 of 7: Seed 100 citizens');
    await user.keyboard('{ArrowRight}');
    expect(screen.getByText('Apply the rules')).toBeInTheDocument();
    await user.keyboard('{End}');
    expect(screen.getByText('Group the findings')).toBeInTheDocument();
    expect(next).toHaveFocus();
    expect(next).toHaveAttribute('aria-disabled', 'true');
    await user.click(next);
    expect(screen.getByText('Group the findings')).toBeInTheDocument();

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('button', { name: 'Next step' })).not.toBeInTheDocument();
    expect(screen.getByText('Discover blind spots.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Step through the run/ })).toHaveFocus();
  });

  it('never presents an AI call as the step that decides who qualifies', () => {
    const deciding = steps.filter((step) => /decides who qualifies/.test(step.purpose));
    expect(deciding.map((step) => step.model)).toEqual(['Code, no AI']);
  });
});
