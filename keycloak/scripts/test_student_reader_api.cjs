"use strict";

async function main() {
  console.log("=== Testing Student Reader API Endpoints ===");

  // 1. Get student token via Keycloak direct grant
  const tokenRes = await fetch("http://localhost:4000/realms/mis-student-portal/protocol/openid-connect/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "password",
      client_id: "student-portal-frontend",
      username: "student@executrain.co.id",
      password: "Student123!",
    }).toString(),
  });

  if (!tokenRes.ok) {
    throw new Error(`Token request failed: ${tokenRes.status} ${await tokenRes.text()}`);
  }
  const tokenData = await tokenRes.json();
  const token = tokenData.access_token;
  console.log("1. Authenticated as student@executrain.co.id successfully.");

  // 2. Fetch /api/v1/internal/courseware/me
  const coursewareRes = await fetch("http://localhost:4000/api/v1/internal/courseware/me", {
    headers: {
      Authorization: `Bearer ${token}`,
      "x-active-role": "student",
    },
  });
  if (!coursewareRes.ok) {
    throw new Error(`Courseware fetch failed: ${coursewareRes.status} ${await coursewareRes.text()}`);
  }
  const coursewareData = await coursewareRes.json();
  console.log(`2. Courseware retrieved. Found ${coursewareData.items?.length ?? 0} courses:`);
  for (const c of coursewareData.items || []) {
    console.log(`   - Course: "${c.courseName}" (ID: ${c.id})`);
    console.log(`     Book Available: ${c.book?.readerAvailable}`);
    console.log(`     Files (${c.files?.length || 0}):`);
    for (const f of c.files || []) {
      console.log(`       * ${f.fileName} (isPdf: ${f.isPdf}, readerAvailable: ${f.readerAvailable})`);
    }
  }

  const activeCourse = coursewareData.items?.[0];
  if (!activeCourse) throw new Error("No courseware found for student!");

  // 3. Test book document info
  console.log("\n3. Testing Book Document Info...");
  const bookDocRes = await fetch(`http://localhost:4000/api/v1/internal/courseware/me/${activeCourse.id}/book/document`, {
    headers: {
      Authorization: `Bearer ${token}`,
      "x-active-role": "student",
    },
  });
  if (!bookDocRes.ok) {
    throw new Error(`Book doc info failed: ${bookDocRes.status} ${await bookDocRes.text()}`);
  }
  const bookDocData = await bookDocRes.json();
  console.log(`   Success! Book Document Info:`, bookDocData);

  // 4. Test rendering page 1 of book
  console.log("\n4. Testing Book Page 1 Image Render...");
  const page1Res = await fetch(`http://localhost:4000/api/v1/internal/courseware/me/${activeCourse.id}/book/document/pages/1`, {
    headers: {
      Authorization: `Bearer ${token}`,
      "x-active-role": "student",
    },
  });
  if (!page1Res.ok) {
    throw new Error(`Page 1 render failed: ${page1Res.status} ${await page1Res.text()}`);
  }
  const page1Buffer = await page1Res.arrayBuffer();
  console.log(`   Success! Page 1 rendered image size: ${page1Buffer.byteLength} bytes, content-type: ${page1Res.headers.get("content-type")}`);

  // 5. Test material practice file document info
  const practicePdf = activeCourse.files.find((f) => f.fileName.includes("Analyzing"));
  if (practicePdf) {
    console.log(`\n5. Testing Practice Material "${practicePdf.fileName}" Document Info...`);
    const matDocRes = await fetch(`http://localhost:4000/api/v1/internal/courseware/me/${activeCourse.id}/materials/${practicePdf.id}/document`, {
      headers: {
        Authorization: `Bearer ${token}`,
        "x-active-role": "student",
      },
    });
    if (!matDocRes.ok) {
      throw new Error(`Material doc info failed: ${matDocRes.status} ${await matDocRes.text()}`);
    }
    const matDocData = await matDocRes.json();
    console.log(`   Success! Material Document Info:`, matDocData);
  }

  console.log("\n=== ALL CHECKS PASSED PERFECTLY ===");
}

main().catch((err) => {
  console.error("Test failed:", err);
  process.exit(1);
});
