import express from 'express';
import { prisma } from '../index.js';
import { authenticate } from '../middleware/auth.js';
import type { AuthRequest } from '../middleware/auth.js';
import { CryptoService } from '../services/crypto.service.js';

const router = express.Router();

// Create key
router.post('/', authenticate, async (req: AuthRequest, res) => {
    const { name, type, value, description, expiresAt } = req.body;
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
                expiresAt: expiresAt ? new Date(expiresAt) : null,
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

// Get keys
router.get('/', authenticate, async (req: AuthRequest, res) => {
    const keys = await prisma.secretKey.findMany({
        include: { creator: { select: { username: true } } },
        orderBy: { createdAt: 'desc' },
    });
    // Values are not decrypted here for security in list view
    const safeKeys = keys.map(k => {
        const { value, iv, tag, ...rest } = k;
        return rest;
    });
    res.json(safeKeys);
});

// Get single key (Decrypted)
router.get('/:id', authenticate, async (req: AuthRequest, res) => {
    const key = await prisma.secretKey.findUnique({
        where: { id: parseInt(req.params.id as string) },
    });

    if (!key) return res.status(404).json({ message: '密钥不存在' });

    // Access Control (Check if user has permission - simple check for now)
    // In a real app, check RBAC or specific key permissions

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

// Delete key (UI confirm needed in frontend)
router.delete('/:id', authenticate, async (req: AuthRequest, res) => {
    try {
        const key = await prisma.secretKey.delete({
            where: { id: parseInt(req.params.id as string) },
        });

        // Audit Log
        await prisma.auditLog.create({
            data: {
                action: 'DELETE',
                details: `Deleted key: ${key.name}`,
                userId: req.user!.id,
            },
        });

        res.json({ message: '密钥删除成功' });
    } catch (error) {
        res.status(500).json({ message: '删除失败' });
    }
});

export default router;
