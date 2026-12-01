"use strict";

module.exports = {
  async up(qi, S) {
    const columns = await qi.describeTable("book");
    if (!columns.outline_file_name) await qi.addColumn("book", "outline_file_name", { type: S.STRING(255), allowNull: true });
    if (!columns.outline_file_url) await qi.addColumn("book", "outline_file_url", { type: S.STRING(2048), allowNull: true });
    if (!columns.outline_cloudinary_public_id) await qi.addColumn("book", "outline_cloudinary_public_id", { type: S.STRING(255), allowNull: true });
  },

  async down(qi) {
    const columns = await qi.describeTable("book");
    if (columns.outline_cloudinary_public_id) await qi.removeColumn("book", "outline_cloudinary_public_id");
    if (columns.outline_file_url) await qi.removeColumn("book", "outline_file_url");
    if (columns.outline_file_name) await qi.removeColumn("book", "outline_file_name");
  },
};
