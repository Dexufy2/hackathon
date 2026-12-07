import { HomeScreen } from './HomeScreen';
import { useTestList } from './useTestList';

// The Dashboard's route element, the index child of the shell's HomeLayout at "/": loads the saved policy checks and
// draws HomeScreen with them. Starting a new policy check happens on Policy Selection (/new).

/** Wires the saved policy checks into the Dashboard. */
export function HomeRoute() {
  const list = useTestList();
  return <HomeScreen tests={list.tests} listStatus={list.status} onRetryList={list.reload} />;
}
