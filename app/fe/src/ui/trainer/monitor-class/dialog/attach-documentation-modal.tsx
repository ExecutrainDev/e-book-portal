"use client";

import { useState } from "react";
import { Button } from "@mis/ui/button";
import { DropBox } from "@mis/ui/drop-box";
import { IconButton } from "@mis/ui/icon-button";
import { Modal } from "@mis/ui/modal";
import { useToast } from "@mis/ui/toast";
import { useApi } from "@/hooks/use-api";

type AttachDocumentationModalProps = {
  open: boolean;
  onClose: () => void;
  trainingId?: string;
  classNameTitle?: string;
};

const fileToBase64 = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read the selected photo."));
    reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
    reader.readAsDataURL(file);
  });

export function AttachDocumentationModal({
  open,
  onClose,
  trainingId,
  classNameTitle = "Power BI Fundamental | 002",
}: AttachDocumentationModalProps) {
  const api = useApi();
  const { showToast } = useToast();
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    if (!photoFile) {
      showToast("Please select a photo documentation first.");
      return;
    }
    if (!trainingId) {
      showToast("Select a training before attaching documentation.");
      return;
    }
    const extension = photoFile.name.toLowerCase().split(".").pop();
    if (!["jpg", "jpeg", "png"].includes(extension ?? "") || (photoFile.type && !["image/jpeg", "image/png"].includes(photoFile.type))) {
      showToast("Only JPG and PNG photos are allowed.");
      return;
    }
    if (!photoFile.size || photoFile.size > 10 * 1024 * 1024) {
      showToast("Photo must be 10 MB or smaller.");
      return;
    }
    setSaving(true);
    try {
      await api(`/api/v1/internal/trainers/me/trainings/${trainingId}/documentation`, {
        method: "PUT",
        body: JSON.stringify({ fileName: photoFile.name, contentBase64: await fileToBase64(photoFile) }),
      });
      showToast(`Documentation photo "${photoFile.name}" attached successfully.`);
      setPhotoFile(null);
      onClose();
    } catch (error) {
      showToast(error instanceof Error ? error.message : "Could not attach the documentation photo.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} className="max-w-[420px] w-full p-5">
      <div className="flex flex-col gap-6">
        {/* Header */}
        <div className="flex items-start justify-between">
          <div className="flex flex-col gap-1">
            <h2 className="text-2xl font-medium text-gray-600 font-sans">Attach Documentation</h2>
            <span className="text-xs text-zinc-950/60 font-sans">{classNameTitle}</span>
          </div>
          <IconButton label="Close" icon="close" size="sm" onClick={onClose} />
        </div>

        {/* Photo Upload Area using DropBox component */}
        <div className="flex flex-col gap-1">
          <DropBox
            label="Photo"
            description="(jpg, png), Maksimal Ukuran 10MB"
            accept=".jpg,.jpeg,.png"
            file={photoFile}
            onFileChange={setPhotoFile}
            showFilePreview={true}
            dropzoneClassName="!border-rose-600 !border !bg-neutral-50 !rounded-xl !p-6"
          />
        </div>

        {/* Stripped 10px dashed separator */}
        <div className="flex w-full items-center py-1">
          <svg className="h-[1px] w-full overflow-visible" xmlns="http://www.w3.org/2000/svg">
            <line
              x1="0"
              y1="0"
              x2="100%"
              y2="0"
              stroke="rgba(9, 9, 11, 0.2)"
              strokeWidth="1"
              strokeDasharray="10 5"
            />
          </svg>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center justify-end gap-3">
          <Button
            variant="ghost"
            className="!text-rose-600 hover:!bg-rose-50 font-sans"
            onClick={onClose}
            disabled={saving}
          >
            Close
          </Button>
          <Button
            variant="primary"
            rightIcon="floppy-disk"
            onClick={handleSave}
            disabled={saving || !trainingId}
            className="font-sans"
          >
            {saving ? "Saving..." : "Save"}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

