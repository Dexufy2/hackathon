import { useSearchParams } from 'react-router';

export const chapters = ['Mathematical intelligence', 'Artificial intelligence', 'Policy intelligence'] as const;

export function useShowcasePage() {
  const [params, setParams] = useSearchParams();
  const value = params.get('page');
  const page = value === '2' ? 1 : value === '3' ? 2 : 0;
  return { page, go: (next: number) => setParams(next === 0 ? {} : { page: String(next + 1) }, { preventScrollReset: true }) };
}
