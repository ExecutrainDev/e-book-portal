import { ROLES, type ActiveRoleAuthContext } from "@mis/shared-types";
import { AppError } from "../../../errors/app-error";
import { studentPicClient } from "../../../integrations/student-api/student-api.client";

export async function assertPicReportAccess(auth: ActiveRoleAuthContext, _trainingId: string, accountId: string | null, status: string) {
  if (auth.activeRole !== ROLES.PIC) return;
  if (!accountId || status !== "COMPLETED") throw new AppError(404, "Training report not found");
  const { accountIds } = await studentPicClient.myAssignedAccountIds(auth);
  if (!accountIds.includes(accountId)) throw new AppError(404, "Training report not found");
}
