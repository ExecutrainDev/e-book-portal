import { QueryTypes } from "sequelize";
import { sequelize } from "../../database/sequelize";

/** Persist ABSENT only for a real session after it ends, never for calendar gaps. */
export async function recordExpiredAttendance(now = new Date()) {
  await sequelize.query(
    `WITH expired_sessions AS MATERIALIZED (
       SELECT ts.id, ts.training_id
       FROM training_session AS ts
       INNER JOIN training AS training ON training.id = ts.training_id
       WHERE ts.starts_at < ts.ends_at
         AND ts.ends_at <= :now
         AND training.status NOT IN ('DRAFT', 'CANCELLED')
         AND EXISTS (
           SELECT 1
           FROM participant AS participant
           WHERE participant.training_id = ts.training_id
             AND NOT EXISTS (
               SELECT 1 FROM attendance
               WHERE attendance.session_id = ts.id
                 AND attendance.participant_id = participant.id
             )
         )
       FOR UPDATE OF ts SKIP LOCKED
     )
     INSERT INTO attendance (id, participant_id, session_id, status, checkin_time, created_at, updated_at)
     SELECT gen_random_uuid(), participant.id, expired_sessions.id, 'ABSENT', NULL, :now, :now
     FROM expired_sessions
     INNER JOIN participant ON participant.training_id = expired_sessions.training_id
     WHERE NOT EXISTS (
       SELECT 1 FROM attendance
       WHERE attendance.session_id = expired_sessions.id
         AND attendance.participant_id = participant.id
     )
     ON CONFLICT (participant_id, session_id) DO NOTHING`,
    { replacements: { now: now.toISOString() }, type: QueryTypes.INSERT },
  );
}
