const TABLE_COLUMNS = {
  book: { cloudinary_public_id: "azure_blob_key" },
  course_outline: { cloudinary_public_id: "azure_blob_key" },
  course_practice_file: {
    cloudinary_public_id: "azure_blob_key",
    cloudinary_resource_type: "azure_container",
    cloudinary_format: "azure_format",
  },
  quotation_document: {
    cloudinary_public_id: "azure_blob_key",
    cloudinary_asset_id: "azure_etag",
  },
  request_form_attachment: {
    cloudinary_public_id: "azure_blob_key",
    cloudinary_asset_id: "azure_etag",
  },
  class_material: {
    cloudinary_public_id: "azure_blob_key",
    cloudinary_resource_type: "azure_container",
    cloudinary_format: "azure_format",
  },
  invoice_attachment: {
    cloudinary_public_id: "azure_blob_key",
    cloudinary_asset_id: "azure_etag",
  },
};

async function renameColumns(queryInterface, mapping) {
  for (const [table, columns] of Object.entries(mapping)) {
    const existing = await queryInterface.describeTable(table);
    for (const [oldName, newName] of Object.entries(columns)) {
      if (existing[oldName] && !existing[newName]) {
        await queryInterface.renameColumn(table, oldName, newName);
        existing[newName] = existing[oldName];
        delete existing[oldName];
      }
    }
  }
}

module.exports = {
  async up(queryInterface) {
    await renameColumns(queryInterface, TABLE_COLUMNS);
  },

  async down(queryInterface) {
    const reverse = Object.fromEntries(Object.entries(TABLE_COLUMNS).map(([table, columns]) => [
      table,
      Object.fromEntries(Object.entries(columns).map(([oldName, newName]) => [newName, oldName])),
    ]));
    await renameColumns(queryInterface, reverse);
  },
};
