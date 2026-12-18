// Standalone entry for the `npm run monitor` one-shot container.
//
// `startHealthMonitoring()` intentionally uses an unref'd timer so the
// embedded (in-process) monitor never keeps the API server alive on its own.
// When run as its own container, though, the process would exit immediately
// with code 0 and Docker would restart it (rebuilding via `premonitor`)
// in a busy loop. This CLI entry keeps the event loop alive explicitly.
import { startHealthMonitoring } from "./monitor";

startHealthMonitoring();

// The monitor's interval timer is unref'd; hold the process open.
setInterval(() => undefined, 60_000);
