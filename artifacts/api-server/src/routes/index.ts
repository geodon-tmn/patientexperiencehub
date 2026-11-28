import { Router, type IRouter } from 'express';
import healthRouter from './health';
import publicRouter from './public';
import authRouter from './auth';
import adminRouter from './admin';

const router: IRouter = Router();

router.use(healthRouter);
router.use('/public', publicRouter);
router.use('/auth', authRouter);
router.use('/admin', adminRouter);

export default router;
