import { redirect } from "next/navigation";
import { PITCH_E_COURSEWARE_ONLY } from "@/lib/pitch-mode";

// PITCH MODE: student portal entry point is e-Courseware (see @/lib/pitch-mode.ts).
export default function HomePage() {
  redirect(PITCH_E_COURSEWARE_ONLY ? "/e-courseware" : "/dashboard");
}
