import express from 'express';
import { AccessRequestStatus } from '@prisma/client';
import { prisma } from '../index.js';
import { authenticate, authorize } from '../middleware/auth.js';
import type { AuthRequest } from '../middleware/auth.js';

const router = express.Router();
const REVIEWABLE_STATUSES: AccessRequestStatus[] = ['APPROVED', 'REJECTED'];

router.use(authenticate);

// Create an access request for a key
router.post('/', async (req: AuthRequest, res) => {
    const { keyId, reason } = req.body;
    const parsedKeyId = Number.parseInt(String(keyId), 10);

    if (Number.isNaN(parsedKeyId)) {
        return res.status(400).json({ message: 'keyId 无效' });
    }

    try {
        const key = await prisma.secretKey.findUnique({
            where: { id: parsedKeyId },
            select: { id: true, name: true, creatorId: true },
        });
        if (!key) return res.status(404).json({ message: '密钥不存在' });
        if (key.creatorId === req.user!.id) {
            return res.status(400).json({ message: '您是该密钥创建者，无需申请' });
        }
        if (req.user!.role === 'ADMIN' || req.user!.role === 'AUDITOR') {
            return res.status(400).json({ message: '当前角色可直接查看密钥，无需申请' });
        }

        const pending = await prisma.accessRequest.findFirst({
            where: {
                keyId: parsedKeyId,
                requesterId: req.user!.id,
                status: 'PENDING',
            },
        });
        if (pending) {
            return res.status(400).json({ message: '已存在待审批申请，请勿重复提交' });
        }

        const created = await prisma.accessRequest.create({
            data: {
                keyId: parsedKeyId,
                requesterId: req.user!.id,
                reason: reason ? String(reason) : null,
            },
            include: {
                key: { select: { name: true, type: true } },
                requester: { select: { username: true, role: true } },
            },
        });

        await prisma.auditLog.create({
            data: {
                action: 'ACCESS_REQUEST_CREATE',
                details: `${req.user!.username} requested access to key ${created.key.name}`,
                userId: req.user!.id,
                keyId: parsedKeyId,
            },
        });

        res.status(201).json(created);
    } catch (error) {
        console.error('提交访问申请失败:', error);
        res.status(500).json({ message: '提交访问申请失败' });
    }
});

// Current user's requests
router.get('/mine', async (req: AuthRequest, res) => {
    try {
        const rows = await prisma.accessRequest.findMany({
            where: { requesterId: req.user!.id },
            include: {
                key: { select: { name: true, type: true } },
                reviewer: { select: { username: true } },
            },
            orderBy: { createdAt: 'desc' },
            take: 200,
        });
        res.json(rows);
    } catch (error) {
        console.error('获取访问申请失败:', error);
        res.status(500).json({ message: '获取访问申请失败' });
    }
});

// Pending requests for admins
router.get('/pending', authorize(['ADMIN']), async (_req: AuthRequest, res) => {
    try {
        const rows = await prisma.accessRequest.findMany({
            where: { status: 'PENDING' },
            include: {
                key: { select: { id: true, name: true, type: true } },
                requester: { select: { id: true, username: true, role: true } },
            },
            orderBy: { createdAt: 'asc' },
            take: 200,
        });
        res.json(rows);
    } catch (error) {
        console.error('获取待审批访问申请失败:', error);
        res.status(500).json({ message: '获取待审批访问申请失败' });
    }
});

// All requests for admins
router.get('/all', authorize(['ADMIN']), async (req: AuthRequest, res) => {
    const { status, requester } = req.query;
    const where: any = {};

    if (status && ['PENDING', 'APPROVED', 'REJECTED'].includes(String(status))) {
        where.status = String(status);
    }
    if (requester) {
        where.requester = { username: { contains: String(requester) } };
    }

    try {
        const rows = await prisma.accessRequest.findMany({
            where,
            include: {
                key: { select: { id: true, name: true, type: true } },
                requester: { select: { id: true, username: true, role: true } },
                reviewer: { select: { id: true, username: true } },
            },
            orderBy: { createdAt: 'desc' },
            take: 300,
        });
        res.json(rows);
    } catch (error) {
        console.error('获取访问申请记录失败:', error);
        res.status(500).json({ message: '获取访问申请记录失败' });
    }
});

// Review request by admin
router.patch('/:id/review', authorize(['ADMIN']), async (req: AuthRequest, res) => {
    const idParam = req.params.id;
    const idValue = Array.isArray(idParam) ? idParam[0] : idParam;
    const requestId = Number.parseInt(String(idValue), 10);
    const { status, reviewNote, approvedHours } = req.body;
    const reviewStatus = String(status) as AccessRequestStatus;

    if (Number.isNaN(requestId)) {
        return res.status(400).json({ message: '申请 ID 无效' });
    }
    if (!REVIEWABLE_STATUSES.includes(reviewStatus)) {
        return res.status(400).json({ message: 'status 仅支持 APPROVED / REJECTED' });
    }

    try {
        const existing = await prisma.accessRequest.findUnique({
            where: { id: requestId },
            include: { key: { select: { name: true } }, requester: { select: { username: true } } },
        });
        if (!existing) return res.status(404).json({ message: '申请不存在' });
        if (existing.status !== 'PENDING') {
            return res.status(400).json({ message: '该申请已被处理' });
        }

        const duration = Number.parseInt(String(approvedHours), 10);
        const hours = !Number.isNaN(duration) && duration > 0 ? duration : 24;
        const approvedUntil = reviewStatus === 'APPROVED'
            ? new Date(Date.now() + hours * 60 * 60 * 1000)
            : null;

        const updated = await prisma.accessRequest.update({
            where: { id: requestId },
            data: {
                status: reviewStatus,
                reviewNote: reviewNote ? String(reviewNote) : null,
                reviewerId: req.user!.id,
                approvedUntil,
            },
            include: {
                key: { select: { id: true, name: true } },
                requester: { select: { id: true, username: true } },
                reviewer: { select: { id: true, username: true } },
            },
        });

        await prisma.auditLog.create({
            data: {
                action: 'ACCESS_REQUEST_REVIEW',
                details: `${req.user!.username} ${reviewStatus} request #${updated.id} for key ${updated.key.name}`,
                userId: req.user!.id,
                keyId: updated.key.id,
            },
        });

        res.json(updated);
    } catch (error) {
        console.error('审批访问申请失败:', error);
        res.status(500).json({ message: '审批访问申请失败' });
    }
});

export default router;
