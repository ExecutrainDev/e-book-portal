const labels: Record<string, string> = {
  PUBLIC: "Public Class",
  PRIVATE: "Private Class",
  INHOUSE: "In-house Class",
  ONLINE_PUBLIC: "Online Public Class",
  ONLINE_PRIVATE: "Online Private Class",
};

export function trainingTypeLabel(type: string): string {
  return labels[type] ?? type;
}
