# VisTeam 密管加密管理系统 (Secret Management System)

visTeam密管加密管理系统是一个全栈、现代化的密钥管理平台，旨在为团队提供安全、可审计、可扩展的密钥存储方案。系统支持 API 密钥、数据库密码、证书等多种类型的加密存储。

## 🛠 技术栈
- **Frontend**: React + TypeScript + Ant Design + Tailwind CSS
- **Backend**: Node.js + Express + Prisma ORM
- **Database**: MySQL 8.0
- **Security**: AES-256-GCM 加密 (主密钥加密方案)
- **Containerization**: Docker + Docker Compose

## 🚀 启动指南 (How to Run)
1. 确保您的机器上已安装并启动 **Docker Desktop**。
2. 在项目根目录下执行以下命令：
   ```bash
   docker compose up --build
   ```
3. 等待容器构建和启动完成。

## 🔗 服务地址 (Services)
- **前端页面**: [http://localhost:3207](http://localhost:3207)
- **后端 API**: [http://localhost:8207/api/health](http://localhost:8207/api/health)
- **MySQL 数据库**: `localhost:3306` (用户: root / 密码: root)

## 🧪 测试账号
- **管理员 (Admin)**: `admin` / `admin123`
- **开发者 (Dev)**: `dev` / `dev123`

## 🛡️ 核心特性
- **加密存储**: 所有密钥值均使用 AES-256-GCM 算法加密，初始向量 (IV) 和 认证标签 (Tag) 分别存储。
- **审计追踪**: 记录每一个密钥的创建、访问和删除行为，支持按用户搜索。
- **UI 确认逻辑**: 删除操作通过 Ant Design Modal 实现友好的风险提示。
- **一键部署**: 100% 容器化，数据库自动初始化并填充演示账号。
