import { Router } from "express";
import { ROLES } from "@mis/shared-types";
import { NotificationTemplate } from "../../database/models";
import { AppError } from "../../errors/app-error";
import { authorizeActiveRole } from "../../middlewares/authorize.middleware";
import { authorizedBusinessHandler } from "../../utils/authorized-business-handler";
import { sequelize } from "../../database/sequelize";
import { appendRequestAuditTrail } from "../audit-trail/audit-trail.service";
import { parseRecipients, PORTAL_ACCOUNT_ACTIVATION_TRIGGER, validateTemplateText } from "./notification-template.service";

export const notificationTemplatesRouter = Router();
notificationTemplatesRouter.use(authorizeActiveRole(ROLES.ADMIN));

function serialize(template: NotificationTemplate) {
  return {
    id: template.id,
    triggerKey: template.trigger_key,
    trigger: template.trigger_label ?? template.name,
    channel: template.channel,
    templateName: template.name,
    status: template.is_active ? "ACTIVE" : "INACTIVE",
    subject: template.subject_email,
    description: template.description ?? "",
    bodyPreview: template.content,
    variables: template.variables,
    toRecipients: template.to_recipients,
    ccRecipients: template.cc_recipients,
    updatedAt: template.updated_at,
  };
}

notificationTemplatesRouter.get(
  "/",
  authorizedBusinessHandler({ roles: [ROLES.ADMIN] }, async (_auth, _req, res) => {
    const templates = await NotificationTemplate.findAll({
      where: { channel: ["EMAIL", "IN_APP"] },
      order: [["created_at", "ASC"]],
    });
    return res.json({ items: templates.filter((template) => template.trigger_key).map(serialize) });
  })
);

notificationTemplatesRouter.put(
  "/:id",
  authorizedBusinessHandler({ roles: [ROLES.ADMIN] }, async (_auth, req, res) => {
    const body = req.body ?? {};
    const subject = typeof body.subject === "string" ? body.subject.trim() : "";
    const content = typeof body.content === "string" ? body.content.replace(/\r\n/g, "\n").trim() : "";
    if (!subject || subject.length > 150) throw new AppError(400, "Subject is required (max 150 characters)");
    if (!content || content.length > 20_000) throw new AppError(400, "Body is required (max 20000 characters)");
    if (typeof body.isActive !== "boolean") throw new AppError(400, "isActive must be true or false");

    const toRecipients = parseRecipients(body.toRecipients, "To recipients");
    const ccRecipients = parseRecipients(body.ccRecipients, "CC recipients");
    const transaction = await sequelize.transaction();
    try {
      const template = await NotificationTemplate.findByPk(req.params.id, {
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
      if (!template || !template.trigger_key) throw new AppError(404, "Notification template not found");
      if (body.isActive && template.channel === "EMAIL" && template.trigger_key !== PORTAL_ACCOUNT_ACTIVATION_TRIGGER && !toRecipients.length) {
        throw new AppError(400, "At least one To recipient is required");
      }
      validateTemplateText(template.trigger_key, subject, content);

      const before = serialize(template);
      await template.update(
        {
          subject_email: subject,
          content,
          is_active: body.isActive,
          to_recipients: toRecipients,
          cc_recipients: ccRecipients,
        },
        { transaction }
      );
      await appendRequestAuditTrail(
        req,
        {
          action: "UPDATE",
          objectType: "NOTIFICATION_TEMPLATE",
          objectId: template.id,
          before,
          after: serialize(template),
          processName: "notification-template-update",
        },
        transaction
      );
      await transaction.commit();
      return res.json({ item: serialize(template) });
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  })
);
