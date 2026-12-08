import { FileDropzone } from '@components/FileDropzone/FileDropzone';
import { homeWords, POLICY_ACCEPT } from '@constants/copy';

// Policy Selection's upload path: the shared drop zone set up for a policy document, with its own words for a refused
// file and for the upload under way. It fills the height its panel gives it.

interface UploadDropzoneProps {
  onFile: (file: File) => void;
  /** The name of the file being uploaded, while it is. */
  uploading?: string;
  /** True while a ready-to-use policy opens instead: the zone takes no file. */
  disabled?: boolean;
  error?: string;
}

/** Shows the policy document drop zone, which says when a file type isn't supported and while one is uploading. */
export function UploadDropzone({ onFile, uploading, disabled = false, error }: UploadDropzoneProps) {
  return (
    <FileDropzone
      accept={POLICY_ACCEPT}
      prompt={homeWords.dropPrompt}
      wrongTypeText={homeWords.wrongType}
      onFile={onFile}
      busy={uploading !== undefined || disabled}
      busyText={uploading === undefined ? undefined : homeWords.uploading(uploading)}
      error={error}
      className="min-h-[220px] flex-1 design:min-h-[264px]"
    />
  );
}
