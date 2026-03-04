import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import type { Request, Response, NextFunction } from 'express';
import { prisma } from '../index.js';

const JWT_SECRET = process.env.JWT_SECRET || 'your-super-secret-key';

export interface AuthRequest extends Request {
    user?: {
        id: number;
        username: string;
        role: string;
    };
}

export const generateToken = (user: { id: number; username: string; role: string }) => {
    return jwt.sign(user, JWT_SECRET as string, { expiresIn: '24h' });
};

export const authenticate = async (req: AuthRequest, res: Response, next: NextFunction) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({ message: '未授权访问' });
    }

    const token = authHeader.split(' ')[1];
    try {
        const decoded = jwt.verify(token as string, JWT_SECRET as string) as any;
        req.user = decoded;
        next();
    } catch (error) {
        return res.status(401).json({ message: '无效的令牌' });
    }
};

export const authorize = (roles: string[]) => {
    return (req: AuthRequest, res: Response, next: NextFunction) => {
        if (!req.user || !roles.includes(req.user.role)) {
            return res.status(403).json({ message: '权限不足' });
        }
        next();
    };
};
