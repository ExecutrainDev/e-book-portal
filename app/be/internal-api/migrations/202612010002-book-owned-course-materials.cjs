"use strict";

module.exports = {
  async up(queryInterface, Sequelize) {
    for (const table of ["course_outline", "course_practice_file"]) {
      const columns = await queryInterface.describeTable(table);
      if (!columns.book_id) {
        await queryInterface.addColumn(table, "book_id", {
          type: Sequelize.UUID,
          allowNull: true,
          references: { model: "book", key: "id" },
          onUpdate: "CASCADE",
          onDelete: "CASCADE",
        });
      }
      const indexName = table === "course_outline" ? "ix_course_outline_book_id" : "ix_course_practice_file_book_id";
      const indexes = await queryInterface.showIndex(table);
      if (!indexes.some(index => index.name === indexName)) {
        await queryInterface.addIndex(table, ["book_id"], { name: indexName });
      }
      // Older files were stored only against a Course. Associate them with
      // that Course's latest Book so existing approvals keep their materials.
      await queryInterface.sequelize.query(`
        UPDATE "${table}" asset
        SET book_id = (
          SELECT b.id
          FROM book b
          WHERE b.course_id = asset.course_id
          ORDER BY b.created_at DESC, b.id DESC
          LIMIT 1
        )
        WHERE asset.book_id IS NULL
          AND EXISTS (SELECT 1 FROM book b WHERE b.course_id = asset.course_id)
      `);
    }
  },

  async down(queryInterface) {
    for (const [table, indexName] of [
      ["course_practice_file", "ix_course_practice_file_book_id"],
      ["course_outline", "ix_course_outline_book_id"],
    ]) {
      const columns = await queryInterface.describeTable(table);
      if (columns.book_id) {
        const indexes = await queryInterface.showIndex(table);
        if (indexes.some(index => index.name === indexName)) await queryInterface.removeIndex(table, indexName);
        await queryInterface.removeColumn(table, "book_id");
      }
    }
  },
};
