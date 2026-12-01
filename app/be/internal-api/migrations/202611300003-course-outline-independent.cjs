"use strict";

module.exports = {
  async up(queryInterface, Sequelize) {
    const tables = await queryInterface.showAllTables();
    if (!tables.includes("course_outline")) {
      await queryInterface.createTable("course_outline", {
        id: { type: Sequelize.UUID, primaryKey: true, allowNull: false },
        course_id: { type: Sequelize.UUID, allowNull: false, references: { model: "course", key: "id" }, onUpdate: "CASCADE", onDelete: "CASCADE" },
        file_name: { type: Sequelize.STRING(255), allowNull: false },
        file_url: { type: Sequelize.STRING(2048), allowNull: false },
        cloudinary_public_id: { type: Sequelize.STRING(255), allowNull: false },
        created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal("CURRENT_TIMESTAMP") },
        updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal("CURRENT_TIMESTAMP") },
      });
      await queryInterface.addIndex("course_outline", ["course_id"], { name: "ix_course_outline_course_id" });
    }

    const bookColumns = await queryInterface.describeTable("book");
    if (bookColumns.outline_file_name && bookColumns.outline_file_url && bookColumns.outline_cloudinary_public_id) {
      await queryInterface.sequelize.query(`
        INSERT INTO course_outline (id, course_id, file_name, file_url, cloudinary_public_id, created_at, updated_at)
        SELECT gen_random_uuid(), course_id, outline_file_name, outline_file_url, outline_cloudinary_public_id, created_at, updated_at
        FROM book
        WHERE outline_file_name IS NOT NULL
          AND outline_file_url IS NOT NULL
          AND outline_cloudinary_public_id IS NOT NULL
          AND NOT EXISTS (
            SELECT 1 FROM course_outline co
            WHERE co.course_id = book.course_id
              AND co.cloudinary_public_id = book.outline_cloudinary_public_id
          )
      `);
      await queryInterface.removeColumn("book", "outline_cloudinary_public_id");
      await queryInterface.removeColumn("book", "outline_file_url");
      await queryInterface.removeColumn("book", "outline_file_name");
    }
  },

  async down(queryInterface, Sequelize) {
    const bookColumns = await queryInterface.describeTable("book");
    if (!bookColumns.outline_file_name) await queryInterface.addColumn("book", "outline_file_name", { type: Sequelize.STRING(255), allowNull: true });
    if (!bookColumns.outline_file_url) await queryInterface.addColumn("book", "outline_file_url", { type: Sequelize.STRING(2048), allowNull: true });
    if (!bookColumns.outline_cloudinary_public_id) await queryInterface.addColumn("book", "outline_cloudinary_public_id", { type: Sequelize.STRING(255), allowNull: true });

    const tables = await queryInterface.showAllTables();
    if (tables.includes("course_outline")) {
      await queryInterface.sequelize.query(`
        WITH latest_outline AS (
          SELECT DISTINCT ON (course_id) course_id, file_name, file_url, cloudinary_public_id
          FROM course_outline
          ORDER BY course_id, created_at DESC, id DESC
        ), latest_book AS (
          SELECT DISTINCT ON (course_id) id, course_id
          FROM book
          ORDER BY course_id, created_at DESC, id DESC
        )
        UPDATE book b
        SET outline_file_name = o.file_name,
            outline_file_url = o.file_url,
            outline_cloudinary_public_id = o.cloudinary_public_id
        FROM latest_book lb
        JOIN latest_outline o ON o.course_id = lb.course_id
        WHERE b.id = lb.id
      `);
      await queryInterface.dropTable("course_outline");
    }
  },
};
