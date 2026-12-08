import { useEffect, useState } from 'react';
import type { ShowcasePopulation } from './populationShowcaseModel';
import type { PopulationReply } from './populationShowcase.worker';

// Starts the showcase population worker once per session and shares its answer with every later visit to page 01.
// Undefined while it draws, null when it can't (no Worker support or a damaged data pack): the page then keeps its
// figures and leaves the population field empty.

let pending: Promise<ShowcasePopulation | null> | undefined;

function drawPopulation(): Promise<ShowcasePopulation | null> {
  pending ??= new Promise((resolve) => {
    if (typeof Worker !== 'function') {
      resolve(null);
      return;
    }
    const worker = new Worker(new URL('./populationShowcase.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (event: MessageEvent<PopulationReply>) => {
      worker.terminate();
      resolve(event.data.ok ? event.data.population : null);
    };
    worker.onerror = () => {
      worker.terminate();
      resolve(null);
    };
  });
  return pending;
}

export function usePopulationShowcase(): ShowcasePopulation | null | undefined {
  const [population, setPopulation] = useState<ShowcasePopulation | null | undefined>(undefined);
  useEffect(() => {
    let live = true;
    void drawPopulation().then((value) => {
      if (live) setPopulation(value);
    });
    return () => {
      live = false;
    };
  }, []);
  return population;
}
