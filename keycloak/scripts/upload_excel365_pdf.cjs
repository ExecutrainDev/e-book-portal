"use strict";

const fs = require("fs");
const path = require("path");
const { Client } = require("pg");
const cloudinary = require("cloudinary").v2;

const PDF_PATH = "C:/Users/notpu/Desktop/Analyzing and Presenting Business Data in Excel 365 - Flipsnack (1).pdf";

cloudinary.config({
  cloud_name: "moswslil",
  api_key: "743498467328552",
  api_secret: "qoQD8oVXkLip9ud5Hlx_a9WWSLI",
  secure: true,
});

async function uploadToCloudinary(filePath, folder, publicId) {
  console.log(`Uploading ${filePath} to Cloudinary folder: ${folder}...`);
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder,
        public_id: publicId,
        resource_type: "image",
        type: "authenticated",
        access_mode: "authenticated",
        format: "pdf",
        overwrite: true,
      },
      (error, result) => {
        if (error) {
          console.error("Cloudinary upload failed:", error);
          return reject(error);
        }
        console.log(`Cloudinary upload success: ${result.public_id} (${result.secure_url})`);
        resolve(result);
      }
    );

    fs.createReadStream(filePath).pipe(stream);
  });
}

async function main() {
  if (!fs.existsSync(PDF_PATH)) {
    throw new Error(`PDF file not found at: ${PDF_PATH}`);
  }
  const stat = fs.statSync(PDF_PATH);
  console.log(`Found PDF: ${path.basename(PDF_PATH)} (${stat.size} bytes)`);

  // 1. Upload to Cloudinary as Course Book
  const bookResult = await uploadToCloudinary(
    PDF_PATH,
    "course-books",
    "course-c1260000-0000-4000-8000-000000000002-excel365"
  );

  // 2. Upload to Cloudinary as Shared Practice Material
  const practiceResult = await uploadToCloudinary(
    PDF_PATH,
    "course-practice-files",
    "practice-excel365-flipsnack"
  );

  // 3. Connect to Database and update Book and Class Material
  const db = new Client({
    host: "localhost",
    port: 1433,
    user: "mis_internal",
    password: "LocalInternalDb_2026!",
    database: "internal_db",
  });
  await db.connect();

  try {
    await db.query("BEGIN");

    const TRAINING_ID = "f1a2c3d4-0020-4000-8000-000000000010"; // E012
    const COURSE_ID = "c1260000-0000-4000-8000-000000000002";   // Power BI / Excel
    const TRAINER_GRADY_ID = "20000000-0000-4000-8000-000000000002";

    // Insert new Book for course
    const bookInsertRes = await db.query(
      `INSERT INTO book (id, course_id, file_url, cloudinary_public_id, created_at, updated_at)
       VALUES (gen_random_uuid(), $1, $2, $3, NOW(), NOW())
       RETURNING id`,
      [COURSE_ID, bookResult.secure_url, bookResult.public_id]
    );
    const newBookId = bookInsertRes.rows[0].id;
    console.log(`Created new Book record with ID: ${newBookId}`);

    // Update training to point to this book
    await db.query(
      `UPDATE training
       SET book_id = $1,
           name = 'Public Workshop: Analyzing and Presenting Business Data in Excel 365',
           updated_at = NOW()
       WHERE id = $2`,
      [newBookId, TRAINING_ID]
    );
    console.log(`Updated Training ${TRAINING_ID} book_id and title.`);

    // Insert class_material practice file for "Read PDF"
    const fileName = "Modul Utama - Analyzing and Presenting Business Data in Excel 365.pdf";
    await db.query(
      `INSERT INTO class_material (
         id, training_id, file_name, material_url, cloudinary_public_id,
         cloudinary_resource_type, cloudinary_format, shared_at,
         uploaded_by_subject, created_at, updated_at
       ) VALUES (
         gen_random_uuid(), $1, $2, $3, $4, $5, $6, NOW(), $7, NOW(), NOW()
       )`,
      [
        TRAINING_ID,
        fileName,
        practiceResult.secure_url,
        practiceResult.public_id,
        "image",
        "pdf",
        TRAINER_GRADY_ID,
      ]
    );
    console.log(`Inserted shared class_material practice file: "${fileName}".`);

    await db.query("COMMIT");
    console.log("\nSUCCESS: Desktop PDF uploaded to Cloudinary and registered in DB!");
  } catch (err) {
    await db.query("ROLLBACK");
    console.error("Database transaction failed:", err);
    throw err;
  } finally {
    await db.end();
  }
}

main().catch((err) => {
  console.error("Upload error:", err);
  process.exit(1);
});
