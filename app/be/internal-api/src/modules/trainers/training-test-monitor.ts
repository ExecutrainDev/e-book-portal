type Assessment = { id: string; kind: "PRE_TEST" | "POST_TEST"; status: "DRAFT" | "PUBLISHED" };
type Submission = { assessment_id: string; participant_id: string; score: number | null };

export function summarizeTrainingTests(participantIds: string[], assessments: Assessment[], submissions: Submission[]) {
  const pre = assessments.find((item) => item.kind === "PRE_TEST" && item.status === "PUBLISHED");
  const post = assessments.find((item) => item.kind === "POST_TEST" && item.status === "PUBLISHED");
  const bySubmission = new Map(submissions.map((item) => [`${item.assessment_id}:${item.participant_id}`, item]));
  const scores = { pre: [] as number[], post: [] as number[], gain: [] as number[] };
  let preTestCount = 0;
  let postTestCount = 0;
  const byParticipant = new Map(participantIds.map((id) => {
    const preSubmission = pre ? bySubmission.get(`${pre.id}:${id}`) : undefined;
    const postSubmission = post ? bySubmission.get(`${post.id}:${id}`) : undefined;
    if (preSubmission) preTestCount += 1;
    if (postSubmission) postTestCount += 1;
    if (preSubmission?.score != null) scores.pre.push(Number(preSubmission.score));
    if (postSubmission?.score != null) scores.post.push(Number(postSubmission.score));
    const gain = preSubmission?.score != null && postSubmission?.score != null
      ? Number(postSubmission.score) - Number(preSubmission.score) : null;
    if (gain != null) scores.gain.push(gain);
    const label = (assessment: Assessment | undefined, submission: Submission | undefined) =>
      !assessment ? "-" : !submission ? "Not Taken" : submission.score == null ? "Taken" : `Taken: ${submission.score}/100`;
    return [id, {
      preTest: label(pre, preSubmission),
      postTest: label(post, postSubmission),
      knowledgeGain: gain == null ? "-" : `${gain > 0 ? "+" : ""}${gain}`,
      gainType: gain != null && gain > 0 ? "high" as const : "moderate" as const,
    }] as const;
  }));
  const average = (values: number[]) => values.length ? Math.round(values.reduce((sum, value) => sum + value, 0) / values.length) : 0;
  return { byParticipant, preTestCount, postTestCount, averagePreTest: average(scores.pre),
    averagePostTest: average(scores.post), averageGain: scores.gain.length ? average(scores.gain) : null };
}
