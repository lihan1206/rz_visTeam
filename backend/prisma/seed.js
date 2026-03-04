import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
const prisma = new PrismaClient();
async function main() {
    const adminPassword = await bcrypt.hash('admin123', 10);
    const devPassword = await bcrypt.hash('dev123', 10);
    // Users
    const admin = await prisma.user.upsert({
        where: { username: 'admin' },
        update: {},
        create: {
            username: 'admin',
            password: adminPassword,
            role: 'ADMIN',
        },
    });
    const dev = await prisma.user.upsert({
        where: { username: 'dev' },
        update: {},
        create: {
            username: 'dev',
            password: devPassword,
            role: 'DEV',
        },
    });
    console.log('Seeding finished.');
}
main()
    .catch((e) => {
    console.error(e);
    process.exit(1);
})
    .finally(async () => {
    await prisma.$disconnect();
});
//# sourceMappingURL=seed.js.map