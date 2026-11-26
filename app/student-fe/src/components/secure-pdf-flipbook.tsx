"use client";

import { PageFlipReader } from "./page-flip-reader";

type Props = {
  open: boolean;
  documentPath: string;
  getAccessToken: () => Promise<string>;
  onClose: () => void;
  documentTitle?: string;
  watermarkText?: string;
};

export function SecurePdfFlipbook({
  open,
  documentPath,
  getAccessToken,
  onClose,
  documentTitle = "Courseware Document",
  watermarkText = "ExecuTrain Student Portal",
}: Props) {
  if (!open) return null;

  return (
    <PageFlipReader
      documentPath={documentPath}
      documentTitle={documentTitle}
      getAccessToken={getAccessToken}
      watermarkText={watermarkText}
      onClose={onClose}
    />
  );
}
