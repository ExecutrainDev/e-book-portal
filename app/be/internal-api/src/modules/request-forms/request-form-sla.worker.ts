import { randomUUID } from "node:crypto";
import { Op } from "sequelize";
import { ROLES } from "@mis/shared-types";
import { sequelize } from "../../database/sequelize";
import { Account, InAppNotification, RequestForm } from "../../database/models";
import { keycloakAccountProvisioner } from "../accounts/keycloak-account-provisioner";
import { backgroundFailure } from "../monitoring/background-failure";
import { REQUEST_FORM_SLA_IN_APP_TRIGGER, renderInAppNotification } from "../notifications/notification-template.service";
import { REQUEST_FORM_SLA_DURATION_MS } from "./request-form-sla";
// Notify Admin when a Request Form has been waiting for 24 hours.
const INTERVAL_MS = 60 * 1000;
const SENT_AT_FORMATTER = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Jakarta",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
type WaitingForm = {
  id: string;
  request_form_number: string;
  training_title: string | null;
  account: { name: string } | null;
  updated_at: Date | string;
  sla_due_at: Date | string | null;
};

function asDate(value: Date | string) {
  return value instanceof Date ? value : new Date(value);
}

export async function processRequestFormSla(now = new Date()) {
  const forms = (await RequestForm.findAll({
    attributes: ["id", "request_form_number", "training_title", "updated_at", "sla_due_at"],
    include: [{ model: Account, as: "account", attributes: ["name"], required: false }],
    where: { status: "WAITING", sla_notified_at: null },
    order: [["updated_at", "ASC"]],
  })) as unknown as WaitingForm[];
  if (!forms.length) return 0;

  const dueForms: Array<{ form: WaitingForm; dueAt: Date }> = [];
  for (const form of forms) {
    // Persist a deadline once. Updating sla_due_at also updates updated_at, so
    // recalculating it on every poll would keep moving the deadline forward.
    const dueAt = form.sla_due_at
      ? asDate(form.sla_due_at)
      : new Date(asDate(form.updated_at).getTime() + REQUEST_FORM_SLA_DURATION_MS);
    if (!form.sla_due_at) {
      await RequestForm.update(
        { sla_due_at: dueAt },
        {
          where: { id: form.id, status: "WAITING", sla_notified_at: null },
        }
      );
    }
    if (dueAt <= now) dueForms.push({ form, dueAt });
  }
  if (!dueForms.length) return 0;

  const admins = await keycloakAccountProvisioner.listRoleMembers(ROLES.ADMIN);
  if (!admins.length) return 0;
  let notifiedCount = 0;
  for (const { form, dueAt } of dueForms) {
    const submittedAt = new Date(dueAt.getTime() - REQUEST_FORM_SLA_DURATION_MS);
    const eventKey = `REQUEST_FORM_SLA:${form.id}:${submittedAt.toISOString()}`;
    await sequelize.transaction(async (transaction) => {
      const [claimedCount] = await RequestForm.update(
        { sla_notified_at: now },
        {
          where: {
            id: form.id,
            status: "WAITING",
            sla_notified_at: null,
            sla_due_at: { [Op.lte]: now },
          },
          transaction,
        }
      );
      if (!claimedCount) return;
      const notification = await renderInAppNotification(REQUEST_FORM_SLA_IN_APP_TRIGGER, {
        request_form_number: form.request_form_number,
        account_name: form.account?.name ?? "",
        training_title: form.training_title ?? "",
        submitted_at: `Dikirim ${SENT_AT_FORMATTER.format(submittedAt)} WIB`,
      }, transaction);
      if (notification) {
        await InAppNotification.bulkCreate(
          admins.map((admin) => ({
            id: randomUUID(),
            recipient_subject: admin.userId,
            event_key: eventKey,
            title: notification.title,
            message: notification.message.slice(0, 500),
            target_path: "/admin/trainings?tab=requested",
            created_at: now,
            read_at: null,
            action_taken_at: null,
          })),
          { transaction }
        );
        notifiedCount += admins.length;
      }
    });
  }
  return notifiedCount;
}

export function startRequestFormSlaWorker() {
  const run = () => {
    void processRequestFormSla()
      .then((count) => {
        backgroundFailure.clear("request-form-sla");
        if (count) console.info(`Sent ${count} Request Form SLA in-app notification(s)`);
      })
      .catch((error: unknown) => {
        backgroundFailure.record("request-form-sla", error);
      });
  };
  run();
  const timer = setInterval(run, INTERVAL_MS);
  timer.unref();
  return () => clearInterval(timer);
}
