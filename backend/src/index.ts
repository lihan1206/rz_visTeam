import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { PrismaClient } from '@prisma/client';

dotenv.config();

import authRoutes from './routes/auth.js';
import keyRoutes from './routes/keys.js';
import logRoutes from './routes/logs.js';
import adminRoutes from './routes/admin.js';
import accessRequestRoutes from './routes/access-requests.js';

const app = express();
const prisma = new PrismaClient();
const PORT = process.env.PORT || 8207;

app.use(cors());
app.use(express.json());

app.use('/api/auth', authRoutes);
app.use('/api/keys', keyRoutes);
app.use('/api/logs', logRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/access-requests', accessRequestRoutes);

// Basic health check
app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', timestamp: new Date() });
});

// Start server
app.listen(PORT, () => {
    console.log(`Server is running accurately at http://localhost:${PORT}`);
});

export { app, prisma };
