import React, { useState, useEffect } from 'react';
import { Row, Col, Card, Statistic, Table, Typography, Tag, Alert } from 'antd';
import { Key, Shield, AlertTriangle, Activity } from 'lucide-react';
import { keyApi, logApi, getStoredUser, type KeyOverview, type SecretKeyItem } from '../services/api';

const { Title } = Typography;

const Dashboard: React.FC = () => {
    const currentUser = getStoredUser();
    const canViewLogs = currentUser?.role === 'ADMIN' || currentUser?.role === 'AUDITOR';
    const [overview, setOverview] = useState<KeyOverview>({
        totalKeys: 0,
        activeKeys: 0,
        inactiveKeys: 0,
        expiredKeys: 0,
        expiringSoon: 0,
        createdLast7Days: 0,
        byType: {},
    });
    const [recentLogs, setRecentLogs] = useState<any[]>([]);
    const [expiringKeys, setExpiringKeys] = useState<SecretKeyItem[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const fetchData = async () => {
            try {
                const [overviewRes, expiringRes] = await Promise.all([
                    keyApi.overview(),
                    keyApi.list({ expiringInDays: 30 }),
                ]);
                setOverview(overviewRes.data);
                setExpiringKeys(expiringRes.data.slice(0, 6));

                if (canViewLogs) {
                    const logsRes = await logApi.list({});
                    setRecentLogs(logsRes.data.slice(0, 6));
                }
            } catch (error) {
                console.error(error);
            } finally {
                setLoading(false);
            }
        };
        fetchData();
    }, []);

    const columns = [
        { title: '时间', dataIndex: 'timestamp', key: 'timestamp', render: (t: string) => new Date(t).toLocaleString() },
        { title: '用户', dataIndex: ['user', 'username'], key: 'user' },
        { title: '操作', dataIndex: 'action', key: 'action' },
        { title: '详情', dataIndex: 'details', key: 'details' },
    ];
    const expiringColumns = [
        { title: '密钥名称', dataIndex: 'name', key: 'name' },
        { title: '类型', dataIndex: 'type', key: 'type', render: (v: string) => <Tag color="blue">{v}</Tag> },
        {
            title: '到期时间',
            dataIndex: 'expiresAt',
            key: 'expiresAt',
            render: (v: string) => (v ? new Date(v).toLocaleString() : '-'),
        },
        {
            title: '状态',
            dataIndex: 'status',
            key: 'status',
            render: (v: string) => <Tag color={v === 'EXPIRED' ? 'red' : 'orange'}>{v}</Tag>,
        },
    ];

    return (
        <div className="space-y-8">
            <div>
                <Title level={2}>系统概览</Title>
                <p className="text-gray-500">欢迎回来，这是您的密钥管理系统实时状态。</p>
            </div>

            <Row gutter={[24, 24]}>
                <Col xs={24} sm={8}>
                    <Card className="shadow-sm">
                        <Statistic
                            title="总密钥数量"
                            value={overview.totalKeys}
                            prefix={<Key className="text-blue-500 mr-2" size={20} />}
                        />
                    </Card>
                </Col>
                <Col xs={24} sm={8}>
                    <Card className="shadow-sm">
                        <Statistic
                            title="活跃状态密钥"
                            value={overview.activeKeys}
                            prefix={<Shield className="text-green-500 mr-2" size={20} />}
                        />
                    </Card>
                </Col>
                <Col xs={24} sm={8}>
                    <Card className="shadow-sm">
                        <Statistic
                            title="7天内到期密钥"
                            value={overview.expiringSoon}
                            prefix={<AlertTriangle className="text-orange-500 mr-2" size={20} />}
                        />
                    </Card>
                </Col>
                <Col xs={24} sm={8}>
                    <Card className="shadow-sm">
                        <Statistic
                            title="已过期密钥"
                            value={overview.expiredKeys}
                            prefix={<AlertTriangle className="text-red-500 mr-2" size={20} />}
                        />
                    </Card>
                </Col>
                <Col xs={24} sm={8}>
                    <Card className="shadow-sm">
                        <Statistic
                            title="非活跃密钥"
                            value={overview.inactiveKeys}
                            prefix={<Shield className="text-gray-500 mr-2" size={20} />}
                        />
                    </Card>
                </Col>
                <Col xs={24} sm={8}>
                    <Card className="shadow-sm">
                        <Statistic
                            title="近7天新建密钥"
                            value={overview.createdLast7Days}
                            prefix={<Activity className="text-cyan-500 mr-2" size={20} />}
                        />
                    </Card>
                </Col>
            </Row>

            <Card title="30天内到期风险密钥" className="shadow-sm">
                <Table
                    columns={expiringColumns}
                    dataSource={expiringKeys}
                    pagination={false}
                    loading={loading}
                    rowKey="id"
                />
            </Card>

            {canViewLogs ? (
                <Card title="最近操作日志" className="shadow-sm">
                    <Table
                        columns={columns}
                        dataSource={recentLogs}
                        pagination={false}
                        loading={loading}
                        rowKey="id"
                    />
                </Card>
            ) : (
                <Alert
                    type="info"
                    showIcon
                    message="日志访问受限"
                    description="当前账号没有审计日志查看权限。若需要访问，请使用 ADMIN 或 AUDITOR 角色。"
                />
            )}
        </div>
    );
};

export default Dashboard;
