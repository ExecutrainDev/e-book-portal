type RequestFormRevisionDetail = {
  item: Record<string, any>;
  courses: Array<Record<string, any>>;
  attachments: Array<{ file_name: string }>;
};

export type RequestFormRevisionSnapshot = { fields: Record<string, string> };

function valueText(value: unknown): string {
  if (value === null || value === undefined || value === "") return "-";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (Array.isArray(value)) return value.map(valueText).filter((entry) => entry !== "-").join(", ") || "-";
  return String(value).replace(/[\r\n]+/g, " ").trim() || "-";
}

function prettyDateList(values: unknown[]): string {
  const dates = [...new Set(values.map((value) => String(value ?? "").slice(0, 10)))]
    .filter((value) => /^\d{4}-\d{2}-\d{2}$/.test(value))
    .sort()
    .map((value) => new Date(`${value}T00:00:00.000Z`));
  const validDates = dates.filter((date) => !Number.isNaN(date.getTime()));
  if (!validDates.length) return "-";

  const groups = new Map<string, Date[]>();
  for (const date of validDates) {
    const key = `${date.getUTCFullYear()}-${date.getUTCMonth()}`;
    const group = groups.get(key) ?? [];
    group.push(date);
    groups.set(key, group);
  }

  const monthYearFormatter = new Intl.DateTimeFormat("en-GB", {
    timeZone: "UTC",
    month: "long",
    year: "numeric",
  });

  return [...groups.values()].map((group) => {
    const segments: string[] = [];
    let rangeStart = group[0];
    let rangeEnd = group[0];
    const flushRange = () => {
      const startDay = String(rangeStart.getUTCDate());
      const endDay = String(rangeEnd.getUTCDate());
      segments.push(rangeStart.getTime() === rangeEnd.getTime() ? startDay : `${startDay}-${endDay}`);
    };

    for (const date of group.slice(1)) {
      const expectedNextDay = new Date(rangeEnd);
      expectedNextDay.setUTCDate(expectedNextDay.getUTCDate() + 1);
      if (date.getTime() === expectedNextDay.getTime()) {
        rangeEnd = date;
        continue;
      }
      flushRange();
      rangeStart = date;
      rangeEnd = date;
    }
    flushRange();
    return `${segments.join(",")} ${monthYearFormatter.format(group[0])}`;
  }).join(", ");
}

function addField(fields: Record<string, string>, label: string, value: unknown) {
  fields[label] = valueText(value);
}

function instructionValue(instructions: string[], label: string): string | null {
  const match = instructions.find((line) => new RegExp(`^${label}:\\s*`, "i").test(line));
  return match?.slice(match.indexOf(":") + 1).trim() ?? null;
}

function instructionEnabled(instructions: string[], pattern: RegExp): boolean {
  return instructions.some((line) => pattern.test(line));
}

export function createRequestFormRevisionSnapshot(detail: RequestFormRevisionDetail): RequestFormRevisionSnapshot {
  const { item } = detail;
  const fields: Record<string, string> = {};
  addField(fields, "Account", item.account_name);
  addField(fields, "PIC Coordinator", item.pic_name);
  addField(fields, "PIC Coordinator Email", item.pic_email);
  addField(fields, "PIC Coordinator Phone", item.pic_phone_number);
  addField(fields, "PIC Lapangan Same as PIC", item.field_pic_is_same_as_pic);
  addField(fields, "PIC Lapangan", item.field_pic_name);
  addField(fields, "PIC Lapangan Phone", item.field_pic_number);
  addField(fields, "PO/SPK Reference", item.po_reference);

  detail.courses.forEach((course, index) => {
    const prefix = detail.courses.length > 1 ? `Course ${index + 1} - ` : "";
    const instructions = String(course.special_instruction ?? "").split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
    const knownInstruction = /^(?:Has (?:Souvenir|Hardcopy Certificate|Hardcopy Manual Book|Training Report):|Training Hours:|(?:Ada )?Pre-Training Assessment|(?:Pre & Post Test|Ada Pre dan Post Test)|Amount Observer:|(?:Field )?PIC (?:Name|Number):)/i;
    addField(fields, `${prefix}Course`, course.course_name ?? course.proposed_course_name);
    addField(fields, `${prefix}Class Format`, course.class_format ?? course.delivery_type);
    addField(fields, `${prefix}Course Type`, course.delivery_type);
    addField(fields, `${prefix}Class Type`, course.service_type);
    addField(fields, `${prefix}Amount Student`, course.amount_student);
    addField(fields, `${prefix}Amount Observer`, course.amount_observer);
    addField(fields, `${prefix}Language`, course.language);
    addField(fields, `${prefix}Training Hours`, instructionValue(instructions, "Training Hours"));
    addField(fields, `${prefix}Session Dates`, prettyDateList(
      (course.sessions ?? []).map((session: { date: unknown }) => session.date),
    ));
    addField(fields, `${prefix}Room Rental`, course.room_rental);
    if (course.room_rental) {
      addField(fields, `${prefix}Room PC`, course.room_pc);
      addField(fields, `${prefix}Room Services`, course.room_services);
    }
    addField(fields, `${prefix}Location Type`, course.location_type);
    addField(fields, `${prefix}Location Name`, course.location_name);
    addField(fields, `${prefix}Location Address`, course.location_address);
    addField(fields, `${prefix}Souvenir`, instructionEnabled(instructions, /^Has Souvenir:\s*Yes$/i));
    addField(fields, `${prefix}Hardcopy Certificate`, instructionEnabled(instructions, /^Has Hardcopy Certificate:\s*Yes$/i));
    addField(fields, `${prefix}Hardcopy Manual Book`, instructionEnabled(instructions, /^Has Hardcopy Manual Book:\s*Yes$/i));
    addField(fields, `${prefix}Training Report`, instructionEnabled(instructions, /^Has Training Report:\s*Yes$/i));
    addField(fields, `${prefix}Pre-Training Assessment`, instructionEnabled(instructions, /^(?:Pre-Training Assessment(?: \(Level 1 Evaluation\))?|Ada Pre-Training Assessment \(Evaluasi Level 1\)):\s*Yes$/i));
    addField(fields, `${prefix}Pre & Post Test`, instructionEnabled(instructions, /^(?:Pre & Post Test(?: \(Level 2 Evaluation\))?|Ada Pre dan Post Test \(Evaluasi Level 2\)):\s*Yes$/i));
    addField(fields, `${prefix}Special Instructions`, instructions.filter((line) => !knownInstruction.test(line)).join("; "));
  });

  addField(fields, "Attachments", detail.attachments.map((attachment) => attachment.file_name).sort());
  return { fields };
}

export function renderRequestFormRevisionChanges(snapshot: unknown, detail: RequestFormRevisionDetail): string {
  const previous = snapshot && typeof snapshot === "object" && "fields" in snapshot
    ? (snapshot as RequestFormRevisionSnapshot).fields
    : null;
  if (!previous || typeof previous !== "object") {
    return "Perubahan data tidak dapat dibandingkan karena snapshot sebelum revisi tidak tersedia.";
  }

  const current = createRequestFormRevisionSnapshot(detail).fields;
  const labels = [...new Set([...Object.keys(previous), ...Object.keys(current)])];
  const changes = labels
    .filter((label) => valueText(previous[label]) !== valueText(current[label]))
    .map((label) => `${label}\nFrom: ${valueText(previous[label])}\nTo: ${valueText(current[label])}`);
  return changes.length ? changes.join("\n\n") : "Tidak ada perubahan data yang terdeteksi.";
}
