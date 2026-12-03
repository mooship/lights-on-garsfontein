import { HEALTH_PATH } from '../../shared/paths';
import { json } from '../lib/http';
import type { Routes } from '../lib/router';

// Liveness only, for uptime monitors: no D1, no secrets, no version, so it also answers while the database is down.
// It is deliberately not rate limited or edge cached, as a monitor must reach the Worker itself.
export const healthRoutes: Routes = {
  [`GET ${HEALTH_PATH}`]: { handler: () => json({ status: 'ok' }) },
};
