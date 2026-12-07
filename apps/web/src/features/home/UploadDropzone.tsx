import { FileDropzone } from '@components/FileDropzone/FileDropzone';
import { homeWords, POLICY_ACCEPT } from '@constants/copy';

// Home's main action: the shared drop zone set up for a policy document, with Home's own words for a refused file and
// for the upload under way. Scales cleanly across desktop and compact viewports.

interface UploadDropzoneProps {
  onFile: (file: File) => void;
  /** The name of the file being uploaded, while it is. */
  uploading?: string;
  error?: string;
}

/** Shows the policy document drop zone, which says when a file type isn't supported and while one is uploading. */
export function UploadDropzone({ onFile, uploading, error }: UploadDropzoneProps) {
  return (
    <FileDropzone
      accept={POLICY_ACCEPT}
      prompt={homeWords.dropPrompt}
      wrongTypeText={homeWords.wrongType}
      onFile={onFile}
      busy={uploading !== undefined}
      busyText={uploading === undefined ? undefined : homeWords.uploading(uploading)}
      error={error}
      className="min-h-[220px] design:min-h-[264px]"
    />
  );
}
