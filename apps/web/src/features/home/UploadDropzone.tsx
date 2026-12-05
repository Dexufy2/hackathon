import { FileDropzone } from '@components/FileDropzone/FileDropzone';
import { homeWords } from '@constants/copy';

// Home's main action: the shared drop zone set up for a policy PDF, with Home's own words for a refused file and for
// the upload under way. 360 px tall at the design width and 300 px at 1280.

interface UploadDropzoneProps {
  onFile: (file: File) => void;
  /** The name of the file being uploaded, while it is. */
  uploading?: string;
  error?: string;
}

/** Shows the policy PDF drop zone, which says when a file isn't a PDF and while one is uploading. */
export function UploadDropzone({ onFile, uploading, error }: UploadDropzoneProps) {
  return (
    <FileDropzone
      accept=".pdf,application/pdf"
      prompt={homeWords.dropPrompt}
      wrongTypeText={homeWords.wrongType}
      onFile={onFile}
      busy={uploading !== undefined}
      busyText={uploading === undefined ? undefined : homeWords.uploading(uploading)}
      error={error}
      className="h-[300px] design:h-[360px]"
    />
  );
}
