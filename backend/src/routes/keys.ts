import express from 'express';
import { prisma } from '../index.js';
import { authenticate } from '../middleware/auth.js';
import type { AuthRequest } from '../middleware/auth.js';
import { CryptoService } from '../services/crypto.service.js';
import { KeyStatus } from '@prisma/client';

const router = express.Router();
const MUTABLE_STATUSES = ['ACTIVE', 'INACTIVE', 'EXPIRED'] as const;

const parseId = (idParam: string): number | null => {
    const id = Number.parseInt(idParam, 10);
    return Number.isNaN(id) ? null : id;
};

const parseDate = (input: unknown): Date | null => {
    if (!input) return null;
    const date = new Date(String(input));
    return Number.isNaN(date.getTime()) ? null : date;
};

const resolveStatus = (status: KeyStatus, expiresAt: Date | null): KeyStatus => {
    if (expiresAt && expiresAt.getTime() <= Date.now()) return 'EXPIRED';
    return status;
};

const sanitizeKey = <T extends { value: string; iv: string; tag: string; status: KeyStatus; expiresAt: Date | null }>(key: T) => {
    const { value, iv, tag, ...rest } = key;
    const isExpired = !!rest.expiresAt && rest.expiresAt.getTime() <= Date.now();
    const normalizedStatus = resolveStatus(rest.status, rest.expiresAt);
    const isExpiringSoon = !!rest.expiresAt && !isExpired && rest.expiresAt.getTime() <= Date.now() + 7 * 24 * 60 * 60 * 1000;
    return {
        ...rest,
        status: normalizedStatus,
        isExpired,
        isExpiringSoon,
    };
};

// Create key
router.post('/', authenticate, async (req: AuthRequest, res) => {
    const { name, type, value, description, expiresAt } = req.body;
    if (!name || !type || !value) {
        return res.status(400).json({ message: 'name/type/value 为必填项' });
    }

    const parsedExpiresAt = expiresAt ? parseDate(expiresAt) : null;
    if (expiresAt && !parsedExpiresAt) {
        return res.status(400).json({ message: 'expiresAt 时间格式无效' });
    }

    try {
        const { value: encryptedValue, iv, tag } = CryptoService.encrypt(value);
        const key = await prisma.secretKey.create({
            data: {
                name,
                type,
                value: encryptedValue,
                iv,
                tag,
                description,
                expiresAt: parsedExpiresAt,
                status: resolveStatus('ACTIVE', parsedExpiresAt),
                creatorId: req.user!.id,
            },
        });

        // Audit Log
        await prisma.auditLog.create({
            data: {
                action: 'CREATE',
                details: `Created key: ${name}`,
                userId: req.user!.id,
                keyId: key.id,
            },
        });

        res.status(201).json(key);
    } catch (error) {
        console.error('创建密钥失败:', error);
        res.status(500).json({ message: '创建密钥失败' });
    }
});

// Key overview for dashboard
router.get('/overview', authenticate, async (_req: AuthRequest, res) => {
    try {
        const keys = await prisma.secretKey.findMany({
            select: { type: true, status: true, expiresAt: true, createdAt: true },
        });

        const now = Date.now();
        const soon = now + 7 * 24 * 60 * 60 * 1000;
        const byType = keys.reduce<Record<string, number>>((acc, key) => {
            acc[key.type] = (acc[key.type] || 0) + 1;
            return acc;
        }, {});

        const activeKeys = keys.filter(k => resolveStatus(k.status, k.expiresAt) === 'ACTIVE').length;
        const inactiveKeys = keys.filter(k => resolveStatus(k.status, k.expiresAt) === 'INACTIVE').length;
        const expiredKeys = keys.filter(k => resolveStatus(k.status, k.expiresAt) === 'EXPIRED').length;
        const expiringSoon = keys.filter(k => !!k.expiresAt && k.expiresAt.getTime() > now && k.expiresAt.getTime() <= soon).length;
        const createdLast7Days = keys.filter(k => k.createdAt.getTime() >= now - 7 * 24 * 60 * 60 * 1000).length;

        res.json({
            totalKeys: keys.length,
            activeKeys,
            inactiveKeys,
            expiredKeys,
            expiringSoon,
            createdLast7Days,
            byType,
        });
    } catch (error) {
        console.error('获取概览失败:', error);
        res.status(500).json({ message: '获取概览失败' });
    }
});

// Get keys with filters
router.get('/', authenticate, async (req: AuthRequest, res) => {
    const { q, type, status, creator, expiringInDays } = req.query;
    const andConditions: any[] = [];

    if (q) {
        andConditions.push({
            OR: [
                { name: { contains: String(q) } },
                { type: { contains: String(q) } },
                { description: { contains: String(q) } },
            ],
        });
    }
    if (type) {
        andConditions.push({ type: String(type) });
    }
    if (creator) {
        andConditions.push({ creator: { username: { contains: String(creator) } } });
    }
    if (status && MUTABLE_STATUSES.includes(String(status) as KeyStatus)) {
        const requestedStatus = String(status) as KeyStatus;
        if (requestedStatus === 'EXPIRED') {
            andConditions.push({
                OR: [
                { status: 'EXPIRED' },
                { expiresAt: { lt: new Date() } },
                ],
            });
        } else if (requestedStatus === 'ACTIVE') {
            andConditions.push({ status: 'ACTIVE' });
            andConditions.push({ OR: [{ expiresAt: null }, { expiresAt: { gte: new Date() } }] });
        } else {
            andConditions.push({ status: 'INACTIVE' });
            andConditions.push({ OR: [{ expiresAt: null }, { expiresAt: { gte: new Date() } }] });
        }
    }
    if (expiringInDays) {
        const days = Number.parseInt(String(expiringInDays), 10);
        if (!Number.isNaN(days) && days > 0) {
            const now = new Date();
            const end = new Date(now.getTime() + days * 24 * 60 * 60 * 1000);
            andConditions.push({ expiresAt: { gte: now, lte: end } });
        }
    }

    const where = andConditions.length > 0 ? { AND: andConditions } : undefined;

    const queryOptions: any = {
        include: { creator: { select: { username: true } } },
        orderBy: { createdAt: 'desc' },
        take: 200,
    };
    if (where) queryOptions.where = where;

    const keys = await prisma.secretKey.findMany(queryOptions);

    res.json(keys.map(sanitizeKey));
});

// Get key history logs
router.get('/:id/history', authenticate, async (req: AuthRequest, res) => {
    const keyId = parseId(req.params.id as string);
    if (!keyId) {
        return res.status(400).json({ message: '密钥 ID 无效' });
    }

    try {
        const history = await prisma.auditLog.findMany({
            where: { keyId },
            include: { user: { select: { username: true, role: true } } },
            orderBy: { timestamp: 'desc' },
            take: 50,
        });
        res.json(history);
    } catch (error) {
        console.error('获取密钥历史失败:', error);
        res.status(500).json({ message: '获取密钥历史失败' });
    }
});

// Get single key (Decrypted)
router.get('/:id', authenticate, async (req: AuthRequest, res) => {
    const keyId = parseId(req.params.id as string);
    if (!keyId) {
        return res.status(400).json({ message: '密钥 ID 无效' });
    }

    const key = await prisma.secretKey.findUnique({
        where: { id: keyId },
    });

    if (!key) return res.status(404).json({ message: '密钥不存在' });

    const isPrivileged = req.user!.role === 'ADMIN' || req.user!.role === 'AUDITOR';
    const isCreator = key.creatorId === req.user!.id;
    if (!isPrivileged && !isCreator) {
        const approvedAccess = await prisma.accessRequest.findFirst({
            where: {
                keyId: key.id,
                requesterId: req.user!.id,
                status: 'APPROVED',
                OR: [{ approvedUntil: null }, { approvedUntil: { gt: new Date() } }],
            },
            orderBy: { updatedAt: 'desc' },
        });
        if (!approvedAccess) {
            return res.status(403).json({ message: '无权限查看密钥明文，请先提交访问申请并等待审批' });
        }
    }

    const decryptedValue = CryptoService.decrypt(key.value, key.iv, key.tag);

    // Audit Log
    await prisma.auditLog.create({
        data: {
            action: 'ACCESS',
            details: `Accessed key: ${key.name}`,
            userId: req.user!.id,
            keyId: key.id,
        },
    });

    res.json({ ...key, value: decryptedValue });
});

// Update key metadata or status
router.put('/:id', authenticate, async (req: AuthRequest, res) => {
    const keyId = parseId(req.params.id as string);
    if (!keyId) {
        return res.status(400).json({ message: '密钥 ID 无效' });
    }

    const { name, type, description, status, expiresAt } = req.body;
    const hasField =
        name !== undefined ||
        type !== undefined ||
        description !== undefined ||
        status !== undefined ||
        expiresAt !== undefined;

    if (!hasField) {
        return res.status(400).json({ message: '没有可更新字段' });
    }
    if (status !== undefined && !MUTABLE_STATUSES.includes(String(status) as KeyStatus)) {
        return res.status(400).json({ message: 'status 取值无效' });
    }

    let parsedExpiresAt: Date | null | undefined = undefined;
    if (expiresAt !== undefined) {
        if (expiresAt === null || expiresAt === '') {
            parsedExpiresAt = null;
        } else {
            parsedExpiresAt = parseDate(expiresAt);
            if (!parsedExpiresAt) {
                return res.status(400).json({ message: 'expiresAt 时间格式无效' });
            }
        }
    }

    try {
        const existing = await prisma.secretKey.findUnique({ where: { id: keyId } });
        if (!existing) {
            return res.status(404).json({ message: '密钥不存在' });
        }

        const nextExpiresAt = parsedExpiresAt !== undefined ? parsedExpiresAt : existing.expiresAt;
        const nextStatus = resolveStatus(
            (status !== undefined ? String(status) : existing.status) as KeyStatus,
            nextExpiresAt
        );
        const updateData: any = {
            status: nextStatus,
        };

        if (name !== undefined) updateData.name = String(name);
        if (type !== undefined) updateData.type = String(type);
        if (description !== undefined) {
            updateData.description = description === null || description === '' ? null : String(description);
        }
        if (parsedExpiresAt !== undefined) updateData.expiresAt = parsedExpiresAt;

        const updated = await prisma.secretKey.update({
            where: { id: keyId },
            data: updateData,
            include: { creator: { select: { username: true } } },
        });

        await prisma.auditLog.create({
            data: {
                action: 'UPDATE',
                details: `Updated key: ${updated.name}`,
                userId: req.user!.id,
                keyId: updated.id,
            },
        });

        res.json(sanitizeKey(updated));
    } catch (error) {
        console.error('更新密钥失败:', error);
        res.status(500).json({ message: '更新密钥失败' });
    }
});

// Rotate key secret value
router.post('/:id/rotate', authenticate, async (req: AuthRequest, res) => {
    const keyId = parseId(req.params.id as string);
    if (!keyId) {
        return res.status(400).json({ message: '密钥 ID 无效' });
    }

    const { value, reason, expiresAt } = req.body;
    if (!value || typeof value !== 'string') {
        return res.status(400).json({ message: '轮换时必须提供新的密钥值' });
    }

    let parsedExpiresAt: Date | null | undefined = undefined;
    if (expiresAt !== undefined) {
        if (expiresAt === null || expiresAt === '') {
            parsedExpiresAt = null;
        } else {
            parsedExpiresAt = parseDate(expiresAt);
            if (!parsedExpiresAt) {
                return res.status(400).json({ message: 'expiresAt 时间格式无效' });
            }
        }
    }

    try {
        const existing = await prisma.secretKey.findUnique({ where: { id: keyId } });
        if (!existing) {
            return res.status(404).json({ message: '密钥不存在' });
        }

        const { value: encryptedValue, iv, tag } = CryptoService.encrypt(value);
        const nextExpiresAt = parsedExpiresAt !== undefined ? parsedExpiresAt : existing.expiresAt;
        const rotateData: any = {
            value: encryptedValue,
            iv,
            tag,
            status: resolveStatus('ACTIVE', nextExpiresAt),
        };
        if (parsedExpiresAt !== undefined) rotateData.expiresAt = parsedExpiresAt;

        const updated = await prisma.secretKey.update({
            where: { id: keyId },
            data: rotateData,
            include: { creator: { select: { username: true } } },
        });

        await prisma.auditLog.create({
            data: {
                action: 'ROTATE',
                details: `Rotated key: ${updated.name}${reason ? `, reason: ${String(reason)}` : ''}`,
                userId: req.user!.id,
                keyId: updated.id,
            },
        });

        res.json(sanitizeKey(updated));
    } catch (error) {
        console.error('轮换密钥失败:', error);
        res.status(500).json({ message: '轮换密钥失败' });
    }
});

// Delete key (UI confirm needed in frontend)
router.delete('/:id', authenticate, async (req: AuthRequest, res) => {
    const keyId = parseId(req.params.id as string);
    if (!keyId) {
        return res.status(400).json({ message: '密钥 ID 无效' });
    }

    try {
        const key = await prisma.secretKey.delete({
            where: { id: keyId },
        });

        // Audit Log
        await prisma.auditLog.create({
            data: {
                action: 'DELETE',
                details: `Deleted key: ${key.name}`,
                userId: req.user!.id,
                keyId: key.id,
            },
        });

        res.json({ message: '密钥删除成功' });
    } catch (error) {
        res.status(500).json({ message: '删除失败' });
    }
});

export default router;
