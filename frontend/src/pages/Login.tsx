import React, { useState } from 'react';
import { Card, Form, Input, Button, message, Typography } from 'antd';
import { useNavigate } from 'react-router-dom';
import { User, Lock, Shield } from 'lucide-react';
import { authApi } from '../services/api';

const { Title, Text } = Typography;

const Login: React.FC = () => {
    const [loading, setLoading] = useState(false);
    const navigate = useNavigate();

    const onFinish = async (values: any) => {
        setLoading(true);
        try {
            const { data } = await authApi.login(values);
            localStorage.setItem('token', data.token);
            localStorage.setItem('user', JSON.stringify(data.user));
            message.success('登录成功');
            window.location.href = '/';
        } catch (error: any) {
            message.error(error.response?.data?.message || '登录失败');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="min-h-screen bg-gray-50 flex flex-col justify-center items-center p-4">
            <div className="mb-8 flex flex-col items-center">
                <div className="mb-4">
                    <img src="/logo.png" alt="visTeam Logo" className="w-16 h-16 rounded-2xl shadow-xl border-2 border-white/50" />
                </div>
                <Title level={3} className="!mb-0">visTeam密管加密管理系统</Title>
                <Text type="secondary">安全、可信、高效的密钥管理</Text>
            </div>

            <Card className="w-full max-w-md shadow-sm border-gray-100">
                <Form layout="vertical" onFinish={onFinish} size="large">
                    <Form.Item
                        name="username"
                        rules={[{ required: true, message: '请输入用户名' }]}
                    >
                        <Input prefix={<User size={18} className="text-gray-400" />} placeholder="用户名" />
                    </Form.Item>
                    <Form.Item
                        name="password"
                        rules={[{ required: true, message: '请输入密码' }]}
                    >
                        <Input.Password prefix={<Lock size={18} className="text-gray-400" />} placeholder="密码" />
                    </Form.Item>
                    <Form.Item>
                        <Button type="primary" htmlType="submit" block loading={loading} className="h-12 text-base">
                            立即登录
                        </Button>
                    </Form.Item>
                </Form>
                <div className="text-center mt-4 text-gray-400 text-sm">
                    默认账号: admin / admin123
                </div>
            </Card>
        </div>
    );
};

export default Login;
