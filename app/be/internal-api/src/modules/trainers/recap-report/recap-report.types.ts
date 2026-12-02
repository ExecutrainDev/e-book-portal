export type RecapParticipant = {
  id: string;
  name: string;
  hasEvaluation: boolean;
  preTestScore: number | null;
  postTestScore: number | null;
  assessmentScores: {
    participation: number; // 1-5
    comprehension: number;
    diligence: number;
    attendance: number;
    computer_proficiency: number;
    independence: number;
    detail_oriented: number;
    work_efficiency: number;
  };
  trainerNote: string;
  trainerSuggestions?: string;
  evaluationFeedback: {
    overall: number;
    instructor_understanding: number;
    instructor_presentation: number;
    class_manual: number;
    impression_company: number;
    customer_services: number;
    recommend: string;
    bestThing: string;
    changeThing: string;
    additionalCourses: string;
    additionalComments: string;
  };
};

export type RecapAttendanceRow = {
  participantId: string;
  participantName: string;
  email: string;
  sessionDate: string;
  checkinTime: string | null;
  status: "PRESENT" | "LATE" | "ABSENT" | "EXCUSED" | "-";
};

export type RecapData = {
  trainingId: string;
  courseName: string;
  courseCode: string;
  accountName: string;
  trainingType: string;
  dateDisplay: string;
  locationName: string;
  locationAddress: string;
  trainerName: string;
  generalManagerName: string;
  trainerNote: string;
  trainerSuggestions?: string;
  participants: RecapParticipant[];
  attendanceRows: RecapAttendanceRow[];
  preTestAvg: number | null;
  postTestAvg: number | null;
  improvedCount: number;
  overallRatingAvg: number;
  book: {
    durationText: string;
    description: string;
    targetAudience: string[];
    prerequisites: string[];
    hardwareRequirements: string[];
    softwareRequirements: string[];
    accessRequirements: string[];
    objectives: string[];
    modules: Array<{
      title: string;
      lessons: string[];
    }>;
    agenda: Array<{
      time: string;
      topic: string;
    }>;
  };
  evaluationSummary: {
    totalParticipants: number;
    totalFeedbackForms: number;
    questionDistribution: Record<
      string,
      { label: string; counts: Record<number, number>; percentages: Record<number, number> }
    >;
    bestThingComments: string[];
    changeThingComments: string[];
    additionalCoursesComments: string[];
    additionalGeneralComments: string[];
  };
};
