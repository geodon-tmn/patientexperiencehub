import { Router, type IRouter } from 'express';
import { requireStaff } from '../../middlewares/auth';
import appointments from './appointments';
import settings from './settings';
import patients from './patients';
import reports from './reports';
import staff from './staff';
import release2 from './release2';

const router: IRouter = Router();
router.use(requireStaff);
router.use((_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});
router.use(appointments);
router.use(settings);
router.use(patients);
router.use(reports);
router.use(staff);
router.use(release2);

export default router;
