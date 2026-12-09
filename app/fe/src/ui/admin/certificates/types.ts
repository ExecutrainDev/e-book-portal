export type CourseAlias = { id: string; trainingId: string; courseName: string; trainingLabel: string; aliasName: string; usedSince: string };
export type CertificateDesignKey = "EXECUTRAIN" | "MICROSOFT";
export type CertificateTemplate = { id: string; designKey: CertificateDesignKey; name: string; serialFormat: string; signee: string; signeeRole: string; signatureImage?: string | null };
export type TrainingOption = { id: string; classCode: string; year: number; courseId?: string; courseName: string; status?: string; allCertificatesIssued?: boolean };
export type IssuedCertificateRecord = TrainingOption & { courseId: string; generatedDate: string; accountIds: string[]; accounts: string; count: number };
export type CertificateData = {
  templates: CertificateTemplate[]; criteria: string; aliases: CourseAlias[];
  courses: { id: string; name: string }[]; accounts: { id: string; name: string }[];
  trainings: TrainingOption[]; issued: IssuedCertificateRecord[];
};
export type TrainingEligibility = {
  training: TrainingOption & { status: string; trainingType: "PUBLIC" | "PRIVATE" | "INHOUSE" | "ONLINE_PUBLIC" | "ONLINE_PRIVATE"; classFormat?: "ONLINE" | "OFFLINE" | "INHOUSE" | "HYBRID"; classPrefix?: "50" | "30"; productType?: string }; ready: boolean; requestFormNumber: string; sessionDates: string[]; trainingDateLabel: string;
  batches: { id: string; classCode: string; year: number; status: string }[];
  participants: { id: string; name: string; accountId: string | null; accountName: string | null; deliveryMode: "ONLINE" | "OFFLINE" | null; certificateId: string | null; serialNumber: string | null;
    eligible: boolean; reasons: string[]; attendanceCount: number; sessionCount: number; submittedCount: number; assessmentCount: number; evaluationSubmitted: boolean }[];
};
export const CERTIFICATES_API = "/api/v1/internal/certificates";
export const errorMessage = (error: unknown) => error instanceof Error ? error.message : "Could not complete the certificate request";
