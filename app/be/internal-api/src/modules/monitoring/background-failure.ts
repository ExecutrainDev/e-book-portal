import { createBackgroundFailureMonitor } from "@mis/logger";
import { recordCriticalAlert } from "./failure-alert.service";
import { logger } from "./logger";

export const backgroundFailure = createBackgroundFailureMonitor({ service: "internal-api", logger, report: recordCriticalAlert });
