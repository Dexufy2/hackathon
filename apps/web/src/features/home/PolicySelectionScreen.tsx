import { ArrowLeft, ArrowRight, ExternalLink } from 'lucide-react';
import { Link } from 'react-router';
import { Button } from '@components/ui/button';
import { samplePolicyThumbnailUrl, samplePolicyUrl, type SamplePolicy } from './samplePolicies';
import { UploadDropzone } from './UploadDropzone';
import type { StartPolicyCheckState, StartingWhat } from './useStartPolicyCheck';

export interface PolicySelectionScreenProps {
  samples: readonly SamplePolicy[];
  starting: StartingWhat | null;
  uploadError?: string;
  sampleError?: StartPolicyCheckState['sampleError'];
  onFile: (file: File) => void;
  onSample: (sample: SamplePolicy) => void;
}

export function PolicySelectionScreen({ samples, starting, uploadError, sampleError, onFile, onSample }: PolicySelectionScreenProps) {
  return (
    <div className="flex flex-col gap-5 md:px-3">
      <div className="flex flex-col items-start gap-1.5">
        <Link to="/" className="inline-flex items-center gap-2 text-sm font-semibold text-signboard hover:underline">
          <ArrowLeft aria-hidden="true" className="size-4" /> Back to Workspace
        </Link>
        <p className="text-sm text-ink-muted">Start an assessment with a policy document.</p>
      </div>
      <UploadDropzone
        onFile={onFile}
        uploading={starting?.kind === 'upload' ? starting.fileName : undefined}
        disabled={starting?.kind === 'sample'}
        error={uploadError}
      />
      <section aria-labelledby="sample-policies">
        <h2 id="sample-policies" className="text-lg font-semibold text-ink">Explore existing policies</h2>
        <p className="mt-0.5 mb-3 text-sm text-ink-muted">Start with Malaysian policy documents from the sample library.</p>
        <div className="rounded-[10px] border border-hairline bg-panel">
          <table className="w-full text-left text-sm text-ink">
            <thead className="bg-[#F1F3F6] text-xs font-semibold text-ink-muted">
              <tr>
                <th scope="col" className="rounded-tl-[9px] px-5 py-3">Policy document</th>
                <th scope="col" className="px-4 py-3">Population scope</th>
                <th scope="col" className="px-4 py-3">Document</th>
                <th scope="col" className="rounded-tr-[9px] px-5 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {samples.map((sample) => {
                const url = samplePolicyUrl(sample);
                const opening = starting?.kind === 'sample' && starting.sampleId === sample.id;
                const error = sampleError?.sampleId === sample.id ? sampleError.message : undefined;
                return (
                  <tr key={sample.id} className="h-23 border-t border-hairline">
                    <td className="w-[52%] px-5 py-2.5">
                      <div className="flex items-center gap-3.5">
                        <img src={samplePolicyThumbnailUrl(sample)} alt="" width={47} height={66} className="h-[66px] w-[47px] shrink-0 rounded-sm border border-hairline object-cover object-top" />
                        <div>
                          <p className="font-semibold">{sample.shortName}</p>
                          <p className="mt-0.5 text-meta text-ink">{sample.title}</p>
                          <p className="mt-0.5 text-xs text-ink-muted">Policy sample based on official guidelines</p>
                          {error && <p id={`sample-error-${sample.id}`} role="alert" className="mt-1 text-sm text-blocked">{error}</p>}
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-2.5">{sample.reachLabel}</td>
                    <td className="px-4 py-2.5">
                      <p className="whitespace-nowrap text-meta text-ink-muted">PDF · {sample.pages} pages</p>
                      <a href={url} target="_blank" rel="noreferrer" aria-label={`View document for ${sample.shortName}`} className="mt-1 inline-flex items-center gap-1 whitespace-nowrap text-meta font-semibold text-signboard hover:underline">View document <ExternalLink aria-hidden="true" className="size-3" /></a>
                    </td>
                    <td className="px-5 py-2.5 text-right">
                      <Button variant="outline" size="sm" disabled={starting !== null} aria-label={`Use policy: ${sample.title}`} aria-describedby={error ? `sample-error-${sample.id}` : undefined} aria-busy={opening || undefined} onClick={() => onSample(sample)}>
                        {opening ? 'Opening…' : <>Use policy <ArrowRight aria-hidden="true" /></>}
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
