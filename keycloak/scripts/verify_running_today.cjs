"use strict";

const BASE_KEYCLOAK = "http://localhost:8080";
const REALM = "mis-student-portal";
const GATEWAY_URL = "http://localhost:4000";

async function main() {
  console.log("=== Verifying Running Dummy Training (E018) via API ===");

  // 1. Authenticate as Grady Archie (Admin)
  const tokenRes = await fetch(`http://localhost:4000/realms/${REALM}/protocol/openid-connect/token`, {
    method: "POST",
    headers: {
      "content-type": "application/x-www-form-urlencoded",
      host: "auth.localhost:4000",
    },
    body: new URLSearchParams({
      grant_type: "password",
      client_id: "mis-student-portal-frontend",
      username: "GradyA@M365x90527621.OnMicrosoft.com",
      password: "123",
    }),
  });

  if (!tokenRes.ok) {
    const txt = await tokenRes.text();
    throw new Error(`Auth failed (${tokenRes.status}): ${txt}`);
  }

  const tokenData = await tokenRes.json();
  const token = tokenData.access_token;
  console.log("Successfully logged in as Grady Archie (Admin).");

  const headers = {
    authorization: `Bearer ${token}`,
    "content-type": "application/json",
    "x-active-role": "admin",
  };

  // 2. Query trainings list for E018
  console.log("\n1. Fetching training list for E018...");
  const listRes = await fetch(
    `${GATEWAY_URL}/api/v1/internal/request-form-review/trainings?search=E018`,
    { headers }
  );
  if (!listRes.ok) {
    throw new Error(`List failed (${listRes.status}): ${await listRes.text()}`);
  }
  const listJson = await listRes.json();
  const trainingItem = listJson.items?.find((t) => t.class_code === "E018");
  if (!trainingItem) {
    throw new Error("E018 not found in training list!");
  }
  console.log("Found E018:", {
    id: trainingItem.id,
    class_code: trainingItem.class_code,
    name: trainingItem.name,
    status: trainingItem.status,
    training_dates: trainingItem.training_dates,
    trainer_name: trainingItem.trainer_name,
    room_name: trainingItem.room_name,
  });

  const trainingId = trainingItem.id;

  // 3. Fetch training detail
  console.log("\n2. Fetching detail for E018...");
  const detailRes = await fetch(
    `${GATEWAY_URL}/api/v1/internal/request-form-review/trainings/${trainingId}/detail`,
    { headers }
  );
  if (!detailRes.ok) {
    throw new Error(`Detail failed (${detailRes.status}): ${await detailRes.text()}`);
  }
  const detailJson = await detailRes.json();
  console.log("Detail loaded:", {
    status: detailJson.training.status,
    book_id: detailJson.training.book_id,
    book_label: detailJson.training.book_label,
    book_options_count: detailJson.training.book_options?.length,
    sessions_count: detailJson.sessions?.length,
  });

  // 4. Fetch participants
  console.log("\n3. Fetching participants for E018...");
  const partRes = await fetch(
    `${GATEWAY_URL}/api/v1/internal/request-form-review/trainings/${trainingId}/participants`,
    { headers }
  );
  if (!partRes.ok) {
    throw new Error(`Participants failed (${partRes.status}): ${await partRes.text()}`);
  }
  const partJson = await partRes.json();
  console.log(
    "Participants:",
    partJson.items?.map((p) => ({
      name: p.name,
      attendance: `${p.attended_sessions}/${p.total_sessions} (${p.attendance_percentage}%)`,
    }))
  );

  // 5. Test Book Change on Running Class
  console.log("\n4. Testing Book Change on ONGOING training...");
  const bookV2Id = "5247cf00-9fc3-4b4d-89f5-26425aed6b0f";
  const bookV1Id = "5247cf00-9fc3-4b4d-89f5-26425aed6b0e";

    const changeBookRes = await fetch(
      `${GATEWAY_URL}/api/v1/internal/request-form-review/trainings/${trainingId}/book`,
      {
        method: "PATCH",
        headers,
        body: JSON.stringify({ bookId: bookV2Id }),
      }
    );
    if (!changeBookRes.ok) {
      throw new Error(`Change book to v2 failed (${changeBookRes.status}): ${await changeBookRes.text()}`);
    }
    const changeBookData = await changeBookRes.json();
    console.log("Successfully changed book to v2 on running class:", changeBookData.item?.book_id);

    // Revert back to v1
    const revertBookRes = await fetch(
      `${GATEWAY_URL}/api/v1/internal/request-form-review/trainings/${trainingId}/book`,
      {
        method: "PATCH",
        headers,
        body: JSON.stringify({ bookId: bookV1Id }),
      }
    );
  if (!revertBookRes.ok) {
    throw new Error(`Reverting book to v1 failed (${revertBookRes.status}): ${await revertBookRes.text()}`);
  }
  console.log("Successfully changed book back to v1 on running class.");

  // 6. Test Merge Candidates on Running Class
  console.log("\n5. Testing Merge Candidates on ONGOING training...");
  const mergeCandidatesRes = await fetch(
    `${GATEWAY_URL}/api/v1/internal/request-form-review/trainings/${trainingId}/mergeable-candidates`,
    { headers }
  );
  if (!mergeCandidatesRes.ok) {
    throw new Error(`Merge candidates failed (${mergeCandidatesRes.status}): ${await mergeCandidatesRes.text()}`);
  }
  const mergeCandidatesJson = await mergeCandidatesRes.json();
  console.log(
    `Merge Candidates count: ${mergeCandidatesJson.items?.length}. Candidates:`,
    mergeCandidatesJson.items?.map((c) => ({
      class_code: c.class_code,
      name: c.name,
      status: c.status,
    }))
  );

  console.log("\n=== ALL VERIFICATIONS PASSED SUCCESSFULLY! ===");
}

main().catch((err) => {
  console.error("Verification failed:", err);
  process.exit(1);
});
