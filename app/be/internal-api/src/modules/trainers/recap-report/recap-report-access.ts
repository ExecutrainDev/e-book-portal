import { ROLES, type ActiveRoleAuthContext } from "@mis/shared-types";
import { TrainerProfile } from "../../../database/models";
import { AppError } from "../../../errors/app-error";
import { studentPicClient } from "../../../integrations/student-api/student-api.client";
import { findTrainingsInTrainerScope } from "../../trainings/trainer-scope";

export async function assertPicReportAccess(auth: ActiveRoleAuthContext, _trainingId: string, accountId: string | null, status: string) {
  if (auth.activeRole !== ROLES.PIC) return;
  if (!accountId || status !== "COMPLETED") throw new AppError(404, "Training report not found");
  const { accountIds } = await studentPicClient.myAssignedAccountIds(auth);
  if (!accountIds.includes(accountId)) throw new AppError(404, "Training report not found");
}

export async function assertTrainerReportAccess(auth: ActiveRoleAuthContext, trainingId: string, status: string) {
  if (auth.activeRole !== ROLES.TRAINER) return;
  if (status !== "COMPLETED") throw new AppError(404, "Training report not found");

  let profile = await TrainerProfile.findOne({ where: { keycloak_subject: auth.userId } });
  if (!profile && auth.email) {
    profile = await TrainerProfile.findOne({ where: { email: auth.email } });
  }
  if (!profile || profile.status !== "ACTIVE") throw new AppError(404, "Training report not found");

  const assignedTrainings = await findTrainingsInTrainerScope(profile.id);
  if (!assignedTrainings.some((training) => training.id === trainingId)) {
    throw new AppError(404, "Training report not found");
  }
}
