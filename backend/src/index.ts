import 'dotenv/config';
import cors from 'cors';
import express from 'express';
import { apiRouter } from './routes/api.js';

const app = express();
const port = Number(process.env.PORT || 4000);

app.use(
  cors({
    origin: process.env.FRONTEND_URL || '*',
  }),
);
app.use(express.json());

app.use('/api/v1', apiRouter);

app.listen(port, () => {
  console.log(`AgentMesh API running on http://localhost:${port}/api/v1`);
});
