import { Router } from 'express';
import { adminRouter } from './admin.routes';
import { aiRouter } from './ai.routes';
import { authRouter } from './auth.routes';
import { financeRouter } from './finance.routes';
import { requestsRouter } from './requests.routes';
import { apiNotFoundHandler } from '../middleware/errorHandler';
import { requireFirebaseAdmin } from '../middleware/firebaseAdminGate';

export const apiRouter = Router();

apiRouter.use(requireFirebaseAdmin);
apiRouter.use('/auth', authRouter);
apiRouter.use('/admin', adminRouter);
apiRouter.use('/requests', requestsRouter);
apiRouter.use('/finance', financeRouter);
apiRouter.use('/', aiRouter);
apiRouter.use(apiNotFoundHandler);
