import express from 'express';
import bcrypt from 'bcryptjs';
import { prisma } from '../index.js';
import { generateToken } from '../middleware/auth.js';
const router = express.Router();
// Register
router.post('/register', async (req, res) => {
    const { username, password, role } = req.body;
    try {
        const hashedPassword = await bcrypt.hash(password, 10);
        const user = await prisma.user.create({
            data: {
                username,
                password: hashedPassword,
                role: role || 'DEV',
            },
        });
        res.status(201).json({ message: '用户注册成功', id: user.id });
    }
    catch (error) {
        res.status(400).json({ message: '注册失败，用户名可能已存在' });
    }
});
// Login
router.post('/login', async (req, res) => {
    const { username, password } = req.body;
    const user = await prisma.user.findUnique({ where: { username } });
    if (!user || !(await bcrypt.compare(password, user.password))) {
        return res.status(401).json({ message: '用户名或密码错误' });
    }
    const token = generateToken({ id: user.id, username: user.username, role: user.role });
    res.json({ token, user: { id: user.id, username: user.username, role: user.role } });
});
export default router;
//# sourceMappingURL=auth.js.map