import 'dotenv/config';
import cors from 'cors';
import express from 'express';
import { apiRouter } from './routes/api.js';

export const app = express();

app.use(
  cors({
    origin: process.env.FRONTEND_URL || '*',
  }),
);
app.use(express.json());

app.use('/api/v1', apiRouter);

export default app;
