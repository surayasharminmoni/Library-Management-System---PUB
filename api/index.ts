import { attachApiErrorHandler, createApiApp } from '../server/app.ts';

const app = createApiApp();
attachApiErrorHandler(app);

export default app;
