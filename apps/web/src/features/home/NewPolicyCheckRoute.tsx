import { PolicySelectionScreen } from './PolicySelectionScreen';
import { SAMPLE_POLICIES } from './samplePolicies';
import { useStartPolicyCheck } from './useStartPolicyCheck';

// Policy Selection's route element, the "/new" child of the shell's HomeLayout: wires the two ways to start a new
// policy check into the screen.

/** Wires the upload and the ready-to-use policies into Policy Selection. */
export function NewPolicyCheckRoute() {
  const start = useStartPolicyCheck();
  return (
    <PolicySelectionScreen
      samples={SAMPLE_POLICIES}
      starting={start.starting}
      uploadError={start.uploadError}
      sampleError={start.sampleError}
      onFile={(file) => void start.upload(file)}
      onSample={(sample) => void start.startSample(sample)}
    />
  );
}
