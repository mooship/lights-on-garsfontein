import type { Routes } from '../lib/router';
import { adminRoutes } from './admin';
import { authRoutes } from './auth';
import { badgeRoutes } from './badge';
import { contactRoutes } from './contact';
import { healthRoutes } from './health';
import { historyRoutes } from './history';
import { pushRoutes } from './push';
import { seoRoutes } from './seo';
import { statusRoutes } from './status';
import { telegramRoutes } from './telegram';

/** Every Worker endpoint. To add one, see README, "Adding an endpoint". */
export const routes: Routes = {
  ...statusRoutes,
  ...badgeRoutes,
  ...historyRoutes,
  ...authRoutes,
  ...adminRoutes,
  ...seoRoutes,
  ...contactRoutes,
  ...pushRoutes,
  ...telegramRoutes,
  ...healthRoutes,
};
