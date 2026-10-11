import { businessDate } from "../utils/domain.js";
import { batchList } from "../modules/inventory/service.js";
import { query } from "../utils/validation.js";
export function startMonitor(pool, env, logger = console) {
  let running = null,
    stopped = false,
    lastSuccessfulScan = null;
  const scan = () => {
    if (stopped || running) return;
    running = (async () => {
      try {
        await batchList(
          pool,
          businessDate(env.PHARMACY_TIMEZONE),
          env.EXPIRY_ALERT_DAYS,
          query.parse({}),
          { alerts: true },
        );
        lastSuccessfulScan = new Date().toISOString();
      } catch (error) {
        logger.error(
          JSON.stringify({
            event: "alert_scan_failed",
            code: error.code ?? "UNKNOWN",
          }),
        );
      } finally {
        running = null;
      }
    })();
  };
  const timer = setInterval(scan, env.ALERT_SCAN_INTERVAL_MINUTES * 60000);
  timer.unref();
  scan();
  return {
    get lastSuccessfulScan() {
      return lastSuccessfulScan;
    },
    async stop() {
      stopped = true;
      clearInterval(timer);
      await running;
    },
  };
}
