import { authorizedBusinessHandler } from "../../utils/authorized-business-handler";
import { Router } from "express";
import { Op } from "sequelize";
import { ACCESS_ACTIONS, ROLES } from "@mis/shared-types";
import { InAppNotification, RequestForm } from "../../database/models";
import { authorizeActiveRole } from "../../middlewares/authorize.middleware";
import { authorizeCapability } from "../../middlewares/authorize-capability.middleware";
import { AppError } from "../../errors/app-error";

export const inAppNotificationsRouter = Router();
inAppNotificationsRouter.use(authorizeActiveRole(ROLES.ADMIN));

inAppNotificationsRouter.get(
  "/",
  authorizeCapability("REQUEST_FORM", ACCESS_ACTIONS.VIEW),
  authorizedBusinessHandler({ resourceGroup: "REQUEST_FORM", action: ACCESS_ACTIONS.VIEW, roles: ["admin"] }, async (auth, req, res) => {
    const recipient = req.auth!.userId;
    const pendingWhere = { recipient_subject: recipient, action_taken_at: null };
    const actionTakenWhere = { recipient_subject: recipient, action_taken_at: { [Op.not]: null } };
    const pendingFormNotifications = await InAppNotification.findAll({
      attributes: ["id", "event_key"],
      where: {
        ...pendingWhere,
        [Op.or]: [
          { event_key: { [Op.like]: "REQUEST_FORM_SUBMITTED:%" } },
          { event_key: { [Op.like]: "REQUEST_FORM_SLA:%" } },
        ],
      },
      raw: true,
    }) as unknown as Array<{ id: string; event_key: string }>;

    // Older notifications can remain pending after their Request/Registration Form
    // has already left WAITING. Reconcile those rows before calculating tab counts.
    const notificationFormIds = [...new Set(pendingFormNotifications.flatMap((item) => {
      const match = item.event_key.match(/^REQUEST_FORM_(?:SUBMITTED|SLA):([0-9a-f-]{36}):/i);
      return match ? [match[1]] : [];
    }))];
    if (notificationFormIds.length) {
      const forms = await RequestForm.findAll({
        attributes: ["id", "status"],
        where: { id: { [Op.in]: notificationFormIds } },
        raw: true,
      }) as unknown as Array<{ id: string; status: string }>;
      const waitingFormIds = new Set(forms.filter((form) => form.status === "WAITING").map((form) => form.id));
      const completedNotificationIds = pendingFormNotifications.flatMap((item) => {
        const formId = item.event_key.match(/^REQUEST_FORM_(?:SUBMITTED|SLA):([0-9a-f-]{36}):/i)?.[1];
        return formId && !waitingFormIds.has(formId) ? [item.id] : [];
      });
      if (completedNotificationIds.length) {
        await InAppNotification.update(
          { action_taken_at: new Date() },
          { where: { id: { [Op.in]: completedNotificationIds }, recipient_subject: recipient, action_taken_at: null } },
        );
      }
    }

    const [pendingItems, actionTakenItems, actionRequiredCount, actionTakenCount, unreadCount] = await Promise.all([
      InAppNotification.findAll({
        attributes: ["id", "title", "message", "target_path", "created_at", "read_at", "action_taken_at"],
        where: pendingWhere,
        order: [["created_at", "DESC"]],
        limit: 50,
        raw: true,
      }),
      InAppNotification.findAll({
        attributes: ["id", "title", "message", "target_path", "created_at", "read_at", "action_taken_at"],
        where: actionTakenWhere,
        order: [["created_at", "DESC"]],
        limit: 50,
        raw: true,
      }),
      InAppNotification.count({ where: pendingWhere }),
      InAppNotification.count({ where: actionTakenWhere }),
      InAppNotification.count({ where: { recipient_subject: recipient, read_at: null } }),
    ]);
    const items = [...pendingItems, ...actionTakenItems].sort((left, right) => new Date(right.created_at).getTime() - new Date(left.created_at).getTime());
    return res.json({ items, actionRequiredCount, actionTakenCount, unreadCount });
  })
);

inAppNotificationsRouter.patch(
  "/:id/read",
  authorizeCapability("REQUEST_FORM", ACCESS_ACTIONS.VIEW),
  authorizedBusinessHandler({ resourceGroup: "REQUEST_FORM", action: ACCESS_ACTIONS.VIEW, roles: ["admin"] }, async (auth, req, res) => {
    const id = req.params.id;
    const notification = await InAppNotification.findOne({
      where: { id, recipient_subject: req.auth!.userId },
      attributes: ["id", "read_at"],
    });
    if (!notification) throw new AppError(404, "Notification not found");
    if (!notification.read_at) await notification.update({ read_at: new Date() });
    return res.json({ item: { id, read: true } });
  })
);

inAppNotificationsRouter.patch(
  "/:id/action-taken",
  authorizeCapability("REQUEST_FORM", ACCESS_ACTIONS.VIEW),
  authorizedBusinessHandler({ resourceGroup: "REQUEST_FORM", action: ACCESS_ACTIONS.VIEW, roles: ["admin"] }, async () => {
    throw new AppError(409, "Action Taken is recorded when Admin approves or returns the Request Form");
  })
);
