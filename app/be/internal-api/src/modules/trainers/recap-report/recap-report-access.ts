import { ROLES, type ActiveRoleAuthContext } from "@mis/shared-types";
import { AppError } from "../../../errors/app-error";
import { studentPicClient } from "../../../integrations/student-api/student-api.client";
import { isTrainingReportReadyForPic } from "./recap-report-readiness";

export async function assertPicReportAccess(auth: ActiveRoleAuthContext, trainingId: string, accountId: string | null, status: string) {
  if (auth.activeRole !== ROLES.PIC) return;
  if (!accountId || status !== "COMPLETED") throw new AppError(404, "Training report not found");
  const { accountIds } = await studentPicClient.myAssignedAccountIds(auth);
  if (!accountIds.includes(accountId)) throw new AppError(404, "Training report not found");
  if (!(await isTrainingReportReadyForPic(trainingId))) throw new AppError(409, "Trainer assessments must be completed for all participants before this report can be downloaded");
}
