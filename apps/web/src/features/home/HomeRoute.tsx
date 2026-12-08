import { useLocation, useOutletContext } from 'react-router';
import { HomeScreen } from './HomeScreen';
import { TestList } from './TestList';
import type { useTestList } from './useTestList';

export function HomeRoute() {
  const list = useOutletContext<ReturnType<typeof useTestList>>();
  const library = useLocation().pathname.replace(/\/$/, '') === '/policies';
  return library
    ? <TestList tests={list.tests} status={list.status} onRetry={list.reload} />
    : <HomeScreen tests={list.tests} listStatus={list.status} onRetryList={list.reload} onDeleted={list.reload} />;
}
