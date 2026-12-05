import { HomeScreen } from './HomeScreen';
import { useStartTest } from './useStartTest';
import { useTestList } from './useTestList';

// Home's route element, the index child of the shell's HomeLayout at "/": loads the past tests and starts new ones,
// then draws HomeScreen with them.

/** Wires the list of past tests and the two ways to start into the Home screen. */
export function HomeRoute() {
  const list = useTestList();
  const start = useStartTest();
  return (
    <HomeScreen
      tests={list.tests}
      listStatus={list.status}
      uploading={start.uploading}
      uploadError={start.uploadError}
      openingExample={start.openingExample}
      exampleError={start.exampleError}
      onFile={(file) => void start.upload(file)}
      onOpenExample={() => void start.openExample()}
      onRetryList={list.reload}
    />
  );
}
