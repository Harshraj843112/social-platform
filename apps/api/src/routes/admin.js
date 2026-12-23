import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import {
  getSettingsList,
  patchSetting,
  getReports,
  getReportStats,
  postResolveReport,
  getUsers,
  patchUserStatus,
  getOverview,
  getAnalytics,
} from '../controllers/adminController.js';
import {
  listHostApplicationsHandler,
  decideHostApplicationHandler,
} from '../controllers/hostController.js';

// Every admin route is gated by requireAuth + requireRole('ADMIN'): the sidebar
// hiding the console is not enough, the API refuses non-admins too.
export const adminRouter = Router();

adminRouter.use(requireAuth, requireRole('ADMIN'));

adminRouter.get('/overview', getOverview);
adminRouter.get('/analytics', getAnalytics);
adminRouter.get('/settings', getSettingsList);
adminRouter.patch('/settings', patchSetting);
adminRouter.get('/reports/stats', getReportStats);
adminRouter.get('/reports', getReports);
adminRouter.post('/reports/:id/resolve', postResolveReport);
adminRouter.get('/users', getUsers);
adminRouter.patch('/users/:id/status', patchUserStatus);
adminRouter.get('/host-applications', listHostApplicationsHandler);
adminRouter.post('/host-applications/:userId/decide', decideHostApplicationHandler);
