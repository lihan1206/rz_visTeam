import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';

const prisma = new PrismaClient();

// Helper for encryption since we might have trouble importing the service directly in a seed script environment
const ALGORITHM = 'aes-256-gcm';
const MASTER_KEY = process.env.MASTER_KEY || 'visteam_secret_key_32_chars_long';

function encrypt(text: string) {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv(ALGORITHM, Buffer.from(MASTER_KEY), iv);
    let encrypted = cipher.update(text, 'utf8', 'hex');
    encrypted += cipher.final('hex');
    const tag = cipher.getAuthTag().toString('hex');
    return { value: encrypted, iv: iv.toString('hex'), tag: tag };
}

async function main() {
    const salt = 10;
    const adminPassword = await bcrypt.hash('admin123', salt);
    const devPassword = await bcrypt.hash('dev123', salt);
    const auditorPassword = await bcrypt.hash('auditor123', salt);
    const operatorPassword = await bcrypt.hash('operator123', salt);

    console.log('开始清理旧数据...');
    await prisma.auditLog.deleteMany({});
    await prisma.secretKey.deleteMany({});
    await prisma.user.deleteMany({});

    console.log('创建用户...');
    const admin = await prisma.user.create({
        data: { username: 'admin', password: adminPassword, role: 'ADMIN' }
    });
    const dev = await prisma.user.create({
        data: { username: 'dev', password: devPassword, role: 'DEV' }
    });
    const auditor = await prisma.user.create({
        data: { username: 'auditor', password: auditorPassword, role: 'AUDITOR' }
    });
    const operator = await prisma.user.create({
        data: { username: 'operator', password: operatorPassword, role: 'OPERATOR' }
    });

    console.log('创建密钥数据...');
    const keysData = [
        { name: '阿里云生产环境 AccessKey', type: 'API Key', value: 'AKIAEXAMPLE123456789', description: '用于生产环境 OSS 和 ECS 自动化管理' },
        { name: '腾讯云核心数据库 (MySQL) 密码', type: 'Password', value: 'Prod_DB_P@ssw0rd_2024', description: '主业务数据库访问凭证' },
        { name: '微信支付平台证书', type: 'Certificate', value: '-----BEGIN CERTIFICATE-----\nMIIFvjCC... (已加密)', description: '电商平台支付回调校验' },
        { name: 'GitHub Actions 部署 Token', type: 'Token', value: 'ghp_exampleTokenForDeploymentOnly', description: 'CI/CD 自动部署流水线使用' },
        { name: 'Redis 集群连接密码', type: 'Password', value: 'Redis_Cluster_Secret_99', description: '中间件缓存层访问控制' },
        { name: '内部私有 Gitlab 访问令牌', type: 'Token', value: 'glpat-exampleGitlabToken2024', description: '研发人员代码拉取与提交' }
    ];

    for (const k of keysData) {
        const { value: encryptedValue, iv, tag } = encrypt(k.value);
        const key = await prisma.secretKey.create({
            data: {
                name: k.name,
                type: k.type,
                value: encryptedValue,
                iv,
                tag,
                description: k.description,
                status: 'ACTIVE',
                creatorId: admin.id
            }
        });

        // 随机产生一些审计日志
        await prisma.auditLog.create({
            data: {
                action: 'CREATE',
                details: `管理员 ${admin.username} 创建了密钥: ${k.name}`,
                userId: admin.id,
                keyId: key.id
            }
        });

        if (Math.random() > 0.5) {
            await prisma.auditLog.create({
                data: {
                    action: 'ACCESS',
                    details: `开发者 ${dev.username} 查看了密钥: ${k.name}`,
                    userId: dev.id,
                    keyId: key.id
                }
            });
        }
    }

    console.log('🎉 数据初始化完成！');
}

main()
    .catch((e) => {
        console.error(e);
        process.exit(1);
    })
    .finally(async () => {
        await prisma.$disconnect();
    });
