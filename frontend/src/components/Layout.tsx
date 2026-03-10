import React from 'react';
import { Layout as AntLayout, Menu, Button } from 'antd';
import { Outlet, useNavigate, useLocation } from 'react-router-dom';
import { Key, BarChart2, List, LogOut, Settings, ClipboardList, CheckCheck } from 'lucide-react';
import { getStoredUser } from '../services/api';

const { Header, Sider, Content } = AntLayout;

const Layout: React.FC = () => {
    const navigate = useNavigate();
    const location = useLocation();
    const currentUser = getStoredUser();
    const canViewLogs = currentUser?.role === 'ADMIN' || currentUser?.role === 'AUDITOR';
    const canViewAdmin = currentUser?.role === 'ADMIN';
    const canViewApprovals = currentUser?.role === 'ADMIN';

    const handleLogout = () => {
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        navigate('/login');
    };

    const menuItems = [
        { key: '/', icon: <BarChart2 size={18} />, label: '仪表盘' },
        { key: '/keys', icon: <Key size={18} />, label: '密钥管理' },
        { key: '/requests', icon: <ClipboardList size={18} />, label: '访问申请' },
        ...(canViewApprovals ? [{ key: '/approvals', icon: <CheckCheck size={18} />, label: '审批中心' }] : []),
        ...(canViewLogs ? [{ key: '/logs', icon: <List size={18} />, label: '审计日志' }] : []),
        ...(canViewAdmin ? [{ key: '/admin', icon: <Settings size={18} />, label: '后台管理' }] : []),
    ];

    return (
        <AntLayout className="min-h-screen">
            <Sider theme="light" className="border-r border-gray-100">
                <div className="flex items-center gap-3 px-6 py-8">
                    <img src="/logo.png" alt="Logo" className="w-10 h-10 rounded-lg shadow-md" />
                    <span className="text-xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-blue-600 to-indigo-600">
                        visTeam密管加密管理系统
                    </span>
                </div>
                <Menu
                    mode="inline"
                    selectedKeys={[location.pathname]}
                    items={menuItems}
                    onClick={({ key }) => navigate(key)}
                    className="border-none"
                />
            </Sider>
            <AntLayout>
                <Header className="bg-white px-8 flex items-center justify-end border-b border-gray-100 h-16">
                    <div className="mr-4 text-sm text-gray-500">
                        {currentUser?.username} · {currentUser?.role}
                    </div>
                    <Button type="text" icon={<LogOut size={16} />} onClick={handleLogout}>
                        退出登录
                    </Button>
                </Header>
                <Content className="p-8 bg-gray-50/50">
                    <div className="max-w-7xl mx-auto">
                        <Outlet />
                    </div>
                </Content>
            </AntLayout>
        </AntLayout>
    );
};

export default Layout;
