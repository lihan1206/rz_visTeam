import React, { useState, useEffect } from 'react';
import { Row, Col, Card, Statistic, Table, Typography } from 'antd';
import { Key, Shield, Clock, Activity } from 'lucide-react';
import { keyApi, logApi } from '../services/api';

const { Title } = Typography;

const Dashboard: React.FC = () => {
    const [stats, setStats] = useState({ totalKeys: 0, activeKeys: 0, logsCount: 0 });
    const [recentLogs, setRecentLogs] = useState([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const fetchData = async () => {
            try {
                const [keysRes, logsRes] = await Promise.all([keyApi.list(), logApi.list({})]);
                setStats({
                    totalKeys: keysRes.data.length,
                    activeKeys: keysRes.data.filter((k: any) => k.status === 'ACTIVE').length,
                    logsCount: logsRes.data.length,
                });
                setRecentLogs(logsRes.data.slice(0, 5));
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
                            title="总密密钥数量"
                            value={stats.totalKeys}
                            prefix={<Key className="text-blue-500 mr-2" size={20} />}
                        />
                    </Card>
                </Col>
                <Col xs={24} sm={8}>
                    <Card className="shadow-sm">
                        <Statistic
                            title="活跃状态密钥"
                            value={stats.activeKeys}
                            prefix={<Shield className="text-green-500 mr-2" size={20} />}
                        />
                    </Card>
                </Col>
                <Col xs={24} sm={8}>
                    <Card className="shadow-sm">
                        <Statistic
                            title="审计日志条数"
                            value={stats.logsCount}
                            prefix={<Activity className="text-orange-500 mr-2" size={20} />}
                        />
                    </Card>
                </Col>
            </Row>

            <Card title="最近操作日志" className="shadow-sm">
                <Table
                    columns={columns}
                    dataSource={recentLogs}
                    pagination={false}
                    loading={loading}
                    rowKey="id"
                />
            </Card>
        </div>
    );
};

export default Dashboard;
