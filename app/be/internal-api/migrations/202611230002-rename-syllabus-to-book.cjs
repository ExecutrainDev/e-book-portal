"use strict";

module.exports = {
  async up(qi) {
    const transaction = await qi.sequelize.transaction();
    try {
      await qi.renameTable("syllabus", "book", { transaction });
      await qi.renameColumn("training", "syllabus_id", "book_id", { transaction });
      await qi.sequelize.query('ALTER INDEX IF EXISTS "ix_syllabus_course_id" RENAME TO "ix_book_course_id"', { transaction });
      await qi.sequelize.query('ALTER INDEX IF EXISTS "ix_training_syllabus_id" RENAME TO "ix_training_book_id"', { transaction });
      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  },

  async down(qi) {
    const transaction = await qi.sequelize.transaction();
    try {
      await qi.renameColumn("training", "book_id", "syllabus_id", { transaction });
      await qi.renameTable("book", "syllabus", { transaction });
      await qi.sequelize.query('ALTER INDEX IF EXISTS "ix_book_course_id" RENAME TO "ix_syllabus_course_id"', { transaction });
      await qi.sequelize.query('ALTER INDEX IF EXISTS "ix_training_book_id" RENAME TO "ix_training_syllabus_id"', { transaction });
      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  },
};
