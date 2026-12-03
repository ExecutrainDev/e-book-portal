import { Router } from "express";
import { Op } from "sequelize";
import { ROLES } from "@mis/shared-types";
import {
  Course,
  CourseCategory,
  Participant,
  StudentMasterProfile,
  Book,
  TrainerProfile,
  Training,
  TrainingSession,
  TrainingTrainerAssignment,
} from "../../database/models";
import { AppError } from "../../errors/app-error";
import { isAzureBlobKey } from "../../services/azure-blob-storage";
import { authorizeActiveRole } from "../../middlewares/authorize.middleware";
import { authorizedBusinessHandler } from "../../utils/authorized-business-handler";
import { materialRows } from "../trainers/training-materials.route";
import { authorizeCoursewarePdf, authorizeCoursewareBookPdf, authorizeTrainerCoursewareBookPdf, authorizeAdminCoursewareBookPdf, authorizeAdminTrainingCoursewareBookPdf, coursewarePdfInfo, coursewarePdfPage } from "./courseware-pdf.service";

export const coursewareRouter = Router();

coursewareRouter.get(
  "/admin/books/:bookId/document",
  authorizeActiveRole(ROLES.ADMIN),
  authorizedBusinessHandler({ roles: [ROLES.ADMIN] }, async (_auth, req, res) => {
    res.set({ "Cache-Control": "private, no-store", Pragma: "no-cache", "X-Content-Type-Options": "nosniff" });
    const document = await authorizeAdminCoursewareBookPdf(req.params.bookId);
    return res.json({ item: await coursewarePdfInfo(document) });
  }),
);

coursewareRouter.get(
  "/admin/books/:bookId/document/pages/:pageNumber",
  authorizeActiveRole(ROLES.ADMIN),
  authorizedBusinessHandler({ roles: [ROLES.ADMIN] }, async (_auth, req, res) => {
    res.set({ "Cache-Control": "private, no-store", Pragma: "no-cache", "X-Content-Type-Options": "nosniff", "Content-Disposition": "inline" });
    const document = await authorizeAdminCoursewareBookPdf(req.params.bookId);
    const result = await coursewarePdfPage(document, Number(req.params.pageNumber));
    return res.type("png").send(result.image);
  }),
);

coursewareRouter.get(
  "/admin/trainings/:trainingId/book/document",
  authorizeActiveRole(ROLES.ADMIN),
  authorizedBusinessHandler({ roles: [ROLES.ADMIN] }, async (_auth, req, res) => {
    res.set({ "Cache-Control": "private, no-store", Pragma: "no-cache", "X-Content-Type-Options": "nosniff" });
    const document = await authorizeAdminTrainingCoursewareBookPdf(req.params.trainingId);
    return res.json({ item: await coursewarePdfInfo(document) });
  }),
);

coursewareRouter.get(
  "/admin/trainings/:trainingId/book/document/pages/:pageNumber",
  authorizeActiveRole(ROLES.ADMIN),
  authorizedBusinessHandler({ roles: [ROLES.ADMIN] }, async (_auth, req, res) => {
    res.set({ "Cache-Control": "private, no-store", Pragma: "no-cache", "X-Content-Type-Options": "nosniff", "Content-Disposition": "inline" });
    const document = await authorizeAdminTrainingCoursewareBookPdf(req.params.trainingId);
    const result = await coursewarePdfPage(document, Number(req.params.pageNumber));
    return res.type("png").send(result.image);
  }),
);

/**
 * GET /api/v1/internal/courseware/me
 * Returns enrolled courseware modules for the logged-in student,
 * dynamically reflecting practice files shared by their trainers.
 */
coursewareRouter.get(
  "/me",
  authorizeActiveRole(ROLES.STUDENT),
  authorizedBusinessHandler({ roles: [ROLES.STUDENT] }, async (auth, _req, res) => {
    res.set("Cache-Control", "no-store");

    const profile = await StudentMasterProfile.findOne({
      where: { keycloak_subject: auth.userId, portal_enabled: true },
      attributes: ["id"],
    });
    if (!profile) throw new AppError(404, "Student profile not found");

    const participants = await Participant.findAll({
      where: { student_subject: auth.userId },
      attributes: ["id", "training_id"],
    });

    if (!participants.length) {
      return res.json({ items: [] });
    }

    const trainingIds = [...new Set(participants.map((p) => p.training_id))];

    const trainings = await Training.findAll({
      where: {
        id: { [Op.in]: trainingIds },
        status: { [Op.notIn]: ["DRAFT", "CANCELLED"] },
      },
      order: [["created_at", "DESC"]],
    });

    if (!trainings.length) {
      return res.json({ items: [] });
    }

    const actualTrainingIds = trainings.map((t) => t.id);
    const courseIds = [...new Set(trainings.map((t) => t.course_id))];

    const courses = await Course.findAll({
      where: { id: { [Op.in]: courseIds } },
      attributes: ["id", "name", "category_id"],
    });
    const categoryIds = [...new Set(courses.map((c) => c.category_id).filter(Boolean))];
    const categories = categoryIds.length
      ? await CourseCategory.findAll({
          where: { id: { [Op.in]: categoryIds } },
          attributes: ["id", "name"],
        })
      : [];

    const books = courseIds.length
      ? await Book.findAll({
          where: { course_id: { [Op.in]: courseIds } },
          attributes: ["id", "course_id", "azure_blob_key", "created_at"],
          order: [["created_at", "DESC"], ["id", "DESC"]],
        })
      : [];
    const bookById = new Map(books.map((item) => [item.id, item]));
    const latestBookByCourse = new Map<string, Book>();
    for (const book of books) if (!latestBookByCourse.has(book.course_id)) latestBookByCourse.set(book.course_id, book);

    const categoryMap = new Map(categories.map((c) => [c.id, c.name]));
    const courseMap = new Map(
      courses.map((c) => [
        c.id,
        {
          name: c.name,
          category: (c.category_id && categoryMap.get(c.category_id)) || "Office & Productivity",
        },
      ])
    );

    // Load trainers assigned to trainings
    const trainerAssignments = await TrainingTrainerAssignment.findAll({
      where: { training_id: { [Op.in]: actualTrainingIds }, ended_at: null },
      attributes: ["training_id", "trainer_profile_id"],
    });
    const trainerProfileIds = [...new Set(trainerAssignments.map((a) => a.trainer_profile_id))];
    const trainerProfiles = trainerProfileIds.length
      ? await TrainerProfile.findAll({
          where: { id: { [Op.in]: trainerProfileIds } },
          attributes: ["id", "name"],
        })
      : [];
    const trainerMap = new Map(trainerProfiles.map((tp) => [tp.id, tp.name]));
    const trainingTrainerMap = new Map(
      trainerAssignments.map((a) => [a.training_id, trainerMap.get(a.trainer_profile_id) || "Trainer"])
    );

    // Load sessions for active trainings to derive period dates
    const allSessions = await TrainingSession.findAll({
      where: { training_id: { [Op.in]: actualTrainingIds } },
      order: [["starts_at", "ASC"]],
      attributes: ["training_id", "session_number", "starts_at", "ends_at"],
    });
    const sessionMap = new Map<string, TrainingSession[]>();
    for (const s of allSessions) {
      const list = sessionMap.get(s.training_id) || [];
      list.push(s);
      sessionMap.set(s.training_id, list);
    }

    // Build courseware list with real shared materials and remote lab details
    const items = await Promise.all(
      trainings.map(async (training) => {
        const courseInfo = courseMap.get(training.course_id) || {
          name: training.name,
          category: "Professional Development",
        };
        const trainerName = trainingTrainerMap.get(training.id) || "Trainer";
        const book = (training.book_id && bookById.get(training.book_id)) || latestBookByCourse.get(training.course_id) || null;

        const allMaterials = await materialRows(training.id);
        const sharedMaterials = allMaterials.filter((m) => m.sharedAt !== null);
        const isShared = sharedMaterials.length > 0;

        const isCompleted = training.status === "COMPLETED";
        const status = isCompleted ? "Completed" : isShared ? "In Progress" : "Locked";
        const progress = isCompleted ? 100 : isShared ? 45 : 0;

        const trainingSessions = sessionMap.get(training.id) || [];
        const firstSession = trainingSessions[0];
        const lastSession = trainingSessions[trainingSessions.length - 1] || firstSession;

        const formatDate = (date?: Date) =>
          date
            ? new Date(date).toLocaleDateString("en-US", {
                month: "short",
                day: "numeric",
                hour: "2-digit",
                minute: "2-digit",
                timeZone: "Asia/Jakarta",
              })
            : "TBA";

        return {
          id: training.id,
          courseName: courseInfo.name,
          category: courseInfo.category,
          book: book ? { fileName: `${courseInfo.name} (Course Book)`, readerAvailable: isAzureBlobKey(book.azure_blob_key) } : null,
          status,
          isShared,
          sharedBy: `${trainerName} (Trainer)`,
          trainerName,
          progress,
          description: isShared
            ? `${sharedMaterials.length} file(s) shared by ${trainerName}.`
            : "Waiting for trainer to release module access in upcoming session.",
          remoteLabUrl: training.remote_lab_url || null,
          remoteLabShared: Boolean(training.remote_lab_url),
          startPeriod: formatDate(firstSession?.starts_at),
          endPeriod: formatDate(lastSession?.ends_at),
          files: sharedMaterials.map((m) => ({
            id: m.id,
            fileName: m.name,
            isPdf: m.isPdf,
            readerAvailable: m.readerAvailable,
            downloadUrl: m.downloadUrl || null,
            type: m.uploadedByTrainer ? "additional_file" : "practice_file",
            sharedAt: m.sharedAt,
          })),
        };
      })
    );

    return res.json({ items });
  })
);

coursewareRouter.get(
  "/me/:trainingId/materials/:materialId/document",
  authorizeActiveRole(ROLES.STUDENT),
  authorizedBusinessHandler({ roles: [ROLES.STUDENT] }, async (auth, req, res) => {
    res.set({ "Cache-Control": "private, no-store", Pragma: "no-cache", "X-Content-Type-Options": "nosniff" });
    const document = await authorizeCoursewarePdf(req.params.trainingId, req.params.materialId, auth.userId);
    return res.json({ item: await coursewarePdfInfo(document) });
  })
);

coursewareRouter.get(
  "/trainer/me/:trainingId/book/document",
  authorizeActiveRole(ROLES.TRAINER),
  authorizedBusinessHandler({ roles: [ROLES.TRAINER] }, async (auth, req, res) => {
    res.set({ "Cache-Control": "private, no-store", Pragma: "no-cache", "X-Content-Type-Options": "nosniff" });
    const document = await authorizeTrainerCoursewareBookPdf(req.params.trainingId, auth.userId, auth.email);
    return res.json({ item: await coursewarePdfInfo(document) });
  }),
);

coursewareRouter.get(
  "/trainer/me/:trainingId/book/document/pages/:pageNumber",
  authorizeActiveRole(ROLES.TRAINER),
  authorizedBusinessHandler({ roles: [ROLES.TRAINER] }, async (auth, req, res) => {
    res.set({ "Cache-Control": "private, no-store", Pragma: "no-cache", "X-Content-Type-Options": "nosniff", "Content-Disposition": "inline" });
    const document = await authorizeTrainerCoursewareBookPdf(req.params.trainingId, auth.userId, auth.email);
    const result = await coursewarePdfPage(document, Number(req.params.pageNumber));
    return res.type("png").send(result.image);
  }),
);

coursewareRouter.get(
  "/me/:trainingId/book/document",
  authorizeActiveRole(ROLES.STUDENT),
  authorizedBusinessHandler({ roles: [ROLES.STUDENT] }, async (auth, req, res) => {
    res.set({ "Cache-Control": "private, no-store", Pragma: "no-cache", "X-Content-Type-Options": "nosniff" });
    const document = await authorizeCoursewareBookPdf(req.params.trainingId, auth.userId);
    return res.json({ item: await coursewarePdfInfo(document) });
  })
);

coursewareRouter.get(
  "/me/:trainingId/book/document/pages/:pageNumber",
  authorizeActiveRole(ROLES.STUDENT),
  authorizedBusinessHandler({ roles: [ROLES.STUDENT] }, async (auth, req, res) => {
    res.set({ "Cache-Control": "private, no-store", Pragma: "no-cache", "X-Content-Type-Options": "nosniff", "Content-Disposition": "inline" });
    const document = await authorizeCoursewareBookPdf(req.params.trainingId, auth.userId);
    const result = await coursewarePdfPage(document, Number(req.params.pageNumber));
    return res.type("png").send(result.image);
  })
);

coursewareRouter.get(
  "/me/:trainingId/materials/:materialId/document/pages/:pageNumber",
  authorizeActiveRole(ROLES.STUDENT),
  authorizedBusinessHandler({ roles: [ROLES.STUDENT] }, async (auth, req, res) => {
    res.set({ "Cache-Control": "private, no-store", Pragma: "no-cache", "X-Content-Type-Options": "nosniff", "Content-Disposition": "inline" });
    const document = await authorizeCoursewarePdf(req.params.trainingId, req.params.materialId, auth.userId);
    const pageNumber = Number(req.params.pageNumber);
    const result = await coursewarePdfPage(document, pageNumber);
    return res.type("png").send(result.image);
  })
);
