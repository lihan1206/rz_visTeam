import express from 'express';
import bcrypt from 'bcryptjs';
import { Role } from '@prisma/client';
import { prisma } from '../index.js';
import { authenticate, authorize } from '../middleware/auth.js';
import type { AuthRequest } from '../middleware/auth.js';

const router = express.Router();
const MANAGED_ROLES: Role[] = ['ADMIN', 'DEV', 'AUDITOR', 'OPERATOR'];

const safeNumber = (value: unknown, fallback = 0): number => {
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    if (typeof value === 'bigint') return Number(value);
    return fallback;
};

router.use(authenticate, authorize(['ADMIN']));

// Admin overview metrics
router.get('/overview', async (_req: AuthRequest, res) => {
    try {
        const now = Date.now();
        const oneDayAgo = new Date(now - 24 * 60 * 60 * 1000);
        const sevenDaysAgo = new Date(now - 7 * 24 * 60 * 60 * 1000);

        const [usersCount, keysCount, activeKeys, inactiveKeys, expiredKeys, logsLast24h, pendingAccessRequests, roleDistributionRaw, actionDistributionRaw] =
            await Promise.all([
                prisma.user.count(),
                prisma.secretKey.count(),
                prisma.secretKey.count({
                    where: {
                        status: 'ACTIVE',
                        OR: [{ expiresAt: null }, { expiresAt: { gte: new Date() } }],
                    },
                }),
                prisma.secretKey.count({
                    where: {
                        status: 'INACTIVE',
                        OR: [{ expiresAt: null }, { expiresAt: { gte: new Date() } }],
                    },
                }),
                prisma.secretKey.count({
                    where: {
                        OR: [{ status: 'EXPIRED' }, { expiresAt: { lt: new Date() } }],
                    },
                }),
                prisma.auditLog.count({
                    where: { timestamp: { gte: oneDayAgo } },
                }),
                prisma.accessRequest.count({
                    where: { status: 'PENDING' },
                }),
                prisma.user.groupBy({
                    by: ['role'],
                    _count: { _all: true },
                }),
                prisma.auditLog.groupBy({
                    by: ['action'],
                    where: { timestamp: { gte: sevenDaysAgo } },
                    _count: { _all: true },
                }),
            ]);

        const roleDistribution = roleDistributionRaw.reduce<Record<string, number>>((acc, item) => {
            acc[item.role] = item._count._all;
            return acc;
        }, {});

        const actionDistributionLast7Days = actionDistributionRaw.reduce<Record<string, number>>((acc, item) => {
            acc[item.action] = item._count._all;
            return acc;
        }, {});

        res.json({
            usersCount,
            keysCount,
            activeKeys,
            inactiveKeys,
            expiredKeys,
            logsLast24h,
            pendingAccessRequests,
            roleDistribution,
            actionDistributionLast7Days,
        });
    } catch (error) {
        console.error('获取后台概览失败:', error);
        res.status(500).json({ message: '获取后台概览失败' });
    }
});

// User management list
router.get('/users', async (req: AuthRequest, res) => {
    const { q, role } = req.query;
    const where: any = {};

    if (q) {
        where.username = { contains: String(q) };
    }
    if (role && MANAGED_ROLES.includes(String(role) as Role)) {
        where.role = String(role) as Role;
    }

    try {
        const users = await prisma.user.findMany({
            where,
            include: {
                _count: {
                    select: {
                        keys: true,
                        auditLogs: true,
                    },
                },
                auditLogs: {
                    select: {
                        action: true,
                        timestamp: true,
                    },
                    orderBy: { timestamp: 'desc' },
                    take: 1,
                },
            },
            orderBy: { createdAt: 'desc' },
            take: 200,
        });

        const safeUsers = users.map((user) => {
            const { password, auditLogs, ...rest } = user;
            return {
                ...rest,
                lastAction: auditLogs[0] || null,
            };
        });

        res.json(safeUsers);
    } catch (error) {
        console.error('获取用户列表失败:', error);
        res.status(500).json({ message: '获取用户列表失败' });
    }
});

// Create user by admin
router.post('/users', async (req: AuthRequest, res) => {
    const { username, password, role } = req.body;
    if (!username || !password) {
        return res.status(400).json({ message: 'username/password 为必填项' });
    }
    if (String(password).length < 6) {
        return res.status(400).json({ message: '密码长度至少 6 位' });
    }

    const targetRole = role && MANAGED_ROLES.includes(String(role) as Role) ? (String(role) as Role) : 'DEV';
    try {
        const hashedPassword = await bcrypt.hash(String(password), 10);
        const user = await prisma.user.create({
            data: {
                username: String(username),
                password: hashedPassword,
                role: targetRole,
            },
            select: {
                id: true,
                username: true,
                role: true,
                createdAt: true,
            },
        });

        await prisma.auditLog.create({
            data: {
                action: 'ADMIN_CREATE_USER',
                details: `Admin ${req.user!.username} created user ${user.username}(${user.role})`,
                userId: req.user!.id,
            },
        });

        res.status(201).json(user);
    } catch (error) {
        console.error('创建用户失败:', error);
        res.status(400).json({ message: '创建失败，用户名可能已存在' });
    }
});

// Update user role
router.patch('/users/:id/role', async (req: AuthRequest, res) => {
    const idParam = req.params.id;
    const idValue = Array.isArray(idParam) ? idParam[0] : idParam;
    if (!idValue) {
        return res.status(400).json({ message: '用户 ID 无效' });
    }
    const userId = Number.parseInt(idValue, 10);
    const { role } = req.body;

    if (Number.isNaN(userId)) {
        return res.status(400).json({ message: '用户 ID 无效' });
    }
    if (!role || !MANAGED_ROLES.includes(String(role) as Role)) {
        return res.status(400).json({ message: 'role 取值无效' });
    }
    if (req.user!.id === userId) {
        return res.status(400).json({ message: '不允许修改当前登录管理员自身角色' });
    }

    try {
        const existing = await prisma.user.findUnique({ where: { id: userId } });
        if (!existing) return res.status(404).json({ message: '用户不存在' });

        const updated = await prisma.user.update({
            where: { id: userId },
            data: { role: String(role) as Role },
            select: { id: true, username: true, role: true, updatedAt: true },
        });

        await prisma.auditLog.create({
            data: {
                action: 'ADMIN_UPDATE_ROLE',
                details: `Admin ${req.user!.username} updated ${updated.username} role to ${updated.role}`,
                userId: req.user!.id,
            },
        });

        res.json(updated);
    } catch (error) {
        console.error('更新用户角色失败:', error);
        res.status(500).json({ message: '更新用户角色失败' });
    }
});

// Reset user password
router.post('/users/:id/reset-password', async (req: AuthRequest, res) => {
    const idParam = req.params.id;
    const idValue = Array.isArray(idParam) ? idParam[0] : idParam;
    if (!idValue) {
        return res.status(400).json({ message: '用户 ID 无效' });
    }
    const userId = Number.parseInt(idValue, 10);
    const { newPassword } = req.body;

    if (Number.isNaN(userId)) {
        return res.status(400).json({ message: '用户 ID 无效' });
    }
    if (!newPassword || String(newPassword).length < 8) {
        return res.status(400).json({ message: '新密码长度至少 8 位' });
    }

    try {
        const existing = await prisma.user.findUnique({ where: { id: userId } });
        if (!existing) return res.status(404).json({ message: '用户不存在' });

        const hashed = await bcrypt.hash(String(newPassword), 10);
        await prisma.user.update({
            where: { id: userId },
            data: { password: hashed },
        });

        await prisma.auditLog.create({
            data: {
                action: 'ADMIN_RESET_PASSWORD',
                details: `Admin ${req.user!.username} reset password for ${existing.username}`,
                userId: req.user!.id,
            },
        });

        res.json({ message: '密码重置成功' });
    } catch (error) {
        console.error('重置密码失败:', error);
        res.status(500).json({ message: '重置密码失败' });
    }
});

// Security risk report
router.get('/risks', async (_req: AuthRequest, res) => {
    try {
        const now = Date.now();
        const sevenDaysLater = new Date(now + 7 * 24 * 60 * 60 * 1000);
        const thirtyDaysAgo = new Date(now - 30 * 24 * 60 * 60 * 1000);

        const [expiredKeys, expiringSoonKeys, inactiveKeys, topAccessRaw] = await Promise.all([
            prisma.secretKey.findMany({
                where: {
                    OR: [{ status: 'EXPIRED' }, { expiresAt: { lt: new Date() } }],
                },
                select: { id: true, name: true, type: true, status: true, expiresAt: true, updatedAt: true },
                orderBy: { updatedAt: 'desc' },
                take: 20,
            }),
            prisma.secretKey.findMany({
                where: {
                    expiresAt: { gte: new Date(), lte: sevenDaysLater },
                },
                select: { id: true, name: true, type: true, status: true, expiresAt: true },
                orderBy: { expiresAt: 'asc' },
                take: 20,
            }),
            prisma.secretKey.findMany({
                where: { status: 'INACTIVE' },
                select: { id: true, name: true, type: true, updatedAt: true },
                orderBy: { updatedAt: 'desc' },
                take: 20,
            }),
            prisma.auditLog.groupBy({
                by: ['keyId'],
                where: {
                    action: 'ACCESS',
                    keyId: { not: null },
                    timestamp: { gte: thirtyDaysAgo },
                },
                _count: { _all: true },
                orderBy: {
                    _count: {
                        keyId: 'desc',
                    },
                },
                take: 10,
            }),
        ]);

        const keyIds = topAccessRaw
            .map((item) => item.keyId)
            .filter((id): id is number => typeof id === 'number');
        const keyMap: Record<number, { id: number; name: string; type: string }> = {};
        if (keyIds.length > 0) {
            const mappedKeys = await prisma.secretKey.findMany({
                where: { id: { in: keyIds } },
                select: { id: true, name: true, type: true },
            });
            mappedKeys.forEach((item) => {
                keyMap[item.id] = item;
            });
        }

        const topAccessedKeys = topAccessRaw
            .map((item) => {
                if (!item.keyId) return null;
                const mappedKey = keyMap[item.keyId];
                if (!mappedKey) return null;
                return {
                    keyId: item.keyId,
                    keyName: mappedKey.name,
                    type: mappedKey.type,
                    accessCount: safeNumber(item._count._all),
                };
            })
            .filter((item): item is { keyId: number; keyName: string; type: string; accessCount: number } => !!item);

        res.json({
            expiredKeys,
            expiringSoonKeys,
            inactiveKeys,
            topAccessedKeys,
        });
    } catch (error) {
        console.error('获取风险报告失败:', error);
        res.status(500).json({ message: '获取风险报告失败' });
    }
});

// Basic backend runtime status
router.get('/runtime', async (_req: AuthRequest, res) => {
    try {
        const dbResult = await prisma.$queryRawUnsafe<any[]>('SELECT 1 AS healthy');
        const dbHealthy = Array.isArray(dbResult) && dbResult.length > 0 && safeNumber(dbResult[0].healthy) === 1;
        res.json({
            service: 'visTeam backend',
            uptimeSeconds: Math.floor(process.uptime()),
            nodeVersion: process.version,
            dbHealthy,
            timestamp: new Date().toISOString(),
        });
    } catch (error) {
        console.error('获取运行状态失败:', error);
        res.status(500).json({ message: '获取运行状态失败' });
    }
});

export default router;
