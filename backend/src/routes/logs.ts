import express from 'express';
import { prisma } from '../index.js';
import { authenticate, authorize } from '../middleware/auth.js';
import type { AuthRequest } from '../middleware/auth.js';

const router = express.Router();

// Get all logs (Auditor or Admin)
router.get('/', authenticate, authorize(['ADMIN', 'AUDITOR']), async (req: AuthRequest, res) => {
    const { user, type, keyId } = req.query;

    const where: any = {};
    if (user) where.user = { username: { contains: String(user) } };
    if (type) where.action = String(type);
    if (keyId) where.keyId = parseInt(String(keyId));

    try {
        const logs = await prisma.auditLog.findMany({
            where,
            include: {
                user: { select: { username: true } },
                key: { select: { name: true } },
            },
            orderBy: { timestamp: 'desc' },
            take: 100,
        });
        res.json(logs);
    } catch (error) {
        res.status(500).json({ message: '获取日志失败' });
    }
});

export default router;
