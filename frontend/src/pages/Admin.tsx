import React, { useEffect, useMemo, useState } from 'react';
import {
    Alert,
    Button,
    Card,
    Descriptions,
    Form,
    Input,
    Modal,
    Row,
    Col,
    Select,
    Space,
    Statistic,
    Table,
    Tabs,
    Tag,
    message,
} from 'antd';
import { ShieldCheck, Users, AlertTriangle, Activity, Plus, KeyRound } from 'lucide-react';
import {
    adminApi,
    getStoredUser,
    type AdminOverview,
    type AdminRisks,
    type AdminUserItem,
    type SessionUser,
} from '../services/api';

const ROLE_OPTIONS: SessionUser['role'][] = ['ADMIN', 'DEV', 'AUDITOR', 'OPERATOR'];

const Admin: React.FC = () => {
    const currentUser = getStoredUser();
    const [loading, setLoading] = useState(true);
    const [overview, setOverview] = useState<AdminOverview>({
        usersCount: 0,
        keysCount: 0,
        activeKeys: 0,
        inactiveKeys: 0,
        expiredKeys: 0,
        logsLast24h: 0,
        pendingAccessRequests: 0,
        roleDistribution: {},
        actionDistributionLast7Days: {},
    });
    const [runtime, setRuntime] = useState<any>(null);
    const [risks, setRisks] = useState<AdminRisks>({
        expiredKeys: [],
        expiringSoonKeys: [],
        inactiveKeys: [],
        topAccessedKeys: [],
    });
    const [users, setUsers] = useState<AdminUserItem[]>([]);
    const [isCreateUserOpen, setIsCreateUserOpen] = useState(false);
    const [isResetPasswordOpen, setIsResetPasswordOpen] = useState(false);
    const [targetUser, setTargetUser] = useState<AdminUserItem | null>(null);

    const [filterForm] = Form.useForm();
    const [createForm] = Form.useForm();
    const [resetForm] = Form.useForm();

    const roleSummary = useMemo(
        () => Object.entries(overview.roleDistribution).map(([role, count]) => `${role}: ${count}`).join(' / '),
        [overview.roleDistribution]
    );

    const actionSummary = useMemo(
        () => Object.entries(overview.actionDistributionLast7Days).slice(0, 8).map(([action, count]) => `${action}: ${count}`).join(' / '),
        [overview.actionDistributionLast7Days]
    );

    const fetchUsers = async (params?: Record<string, unknown>) => {
        const { data } = await adminApi.users(params);
        setUsers(data);
    };

    const fetchAll = async () => {
        setLoading(true);
        try {
            const [overviewRes, runtimeRes, risksRes] = await Promise.all([
                adminApi.overview(),
                adminApi.runtime(),
                adminApi.risks(),
            ]);
            setOverview(overviewRes.data);
            setRuntime(runtimeRes.data);
            setRisks(risksRes.data);
            await fetchUsers();
        } catch (error: any) {
            message.error(error.response?.data?.message || '获取后台数据失败');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchAll();
    }, []);

    const handleFilterUsers = async () => {
        try {
            const values = filterForm.getFieldsValue();
            await fetchUsers({
                q: values.q || undefined,
                role: values.role || undefined,
            });
        } catch {
            message.error('筛选用户失败');
        }
    };

    const handleResetUserFilter = async () => {
        filterForm.resetFields();
        await fetchUsers();
    };

    const handleCreateUser = async (values: any) => {
        try {
            await adminApi.createUser(values);
            message.success('用户创建成功');
            setIsCreateUserOpen(false);
            createForm.resetFields();
            fetchAll();
        } catch (error: any) {
            message.error(error.response?.data?.message || '创建用户失败');
        }
    };

    const handleUpdateRole = async (user: AdminUserItem, role: SessionUser['role']) => {
        if (user.role === role) return;
        try {
            await adminApi.updateUserRole(user.id, role);
            message.success(`已更新 ${user.username} 角色为 ${role}`);
            fetchUsers(filterForm.getFieldsValue());
        } catch (error: any) {
            message.error(error.response?.data?.message || '更新角色失败');
        }
    };

    const openResetPasswordModal = (user: AdminUserItem) => {
        setTargetUser(user);
        resetForm.resetFields();
        setIsResetPasswordOpen(true);
    };

    const handleResetPassword = async (values: any) => {
        if (!targetUser) return;
        try {
            await adminApi.resetUserPassword(targetUser.id, values.newPassword);
            message.success('密码重置成功');
            setIsResetPasswordOpen(false);
            setTargetUser(null);
            resetForm.resetFields();
        } catch (error: any) {
            message.error(error.response?.data?.message || '密码重置失败');
        }
    };

    const userColumns = [
        { title: '用户名', dataIndex: 'username', key: 'username' },
        {
            title: '角色',
            dataIndex: 'role',
            key: 'role',
            render: (_: string, record: AdminUserItem) => (
                <Select
                    value={record.role}
                    className="w-36"
                    options={ROLE_OPTIONS.map(r => ({ value: r, label: r }))}
                    onChange={(value: SessionUser['role']) => handleUpdateRole(record, value)}
                    disabled={record.id === currentUser?.id}
                />
            ),
        },
        { title: '密钥数', dataIndex: ['_count', 'keys'], key: 'keys' },
        { title: '操作日志数', dataIndex: ['_count', 'auditLogs'], key: 'auditLogs' },
        {
            title: '最近操作',
            dataIndex: 'lastAction',
            key: 'lastAction',
            render: (v: AdminUserItem['lastAction']) => (v ? `${v.action} @ ${new Date(v.timestamp).toLocaleString()}` : '-'),
        },
        { title: '创建时间', dataIndex: 'createdAt', key: 'createdAt', render: (t: string) => new Date(t).toLocaleString() },
        {
            title: '操作',
            key: 'actions',
            render: (_: any, record: AdminUserItem) => (
                <Button type="link" onClick={() => openResetPasswordModal(record)}>
                    重置密码
                </Button>
            ),
        },
    ];

    return (
        <div className="space-y-6">
            <div>
                <h2 className="text-2xl font-bold flex items-center gap-2">
                    <ShieldCheck size={24} /> 后台管理
                </h2>
                <p className="text-gray-500">管理员可在此进行用户治理、风险处置与系统运行监控。</p>
            </div>

            <Row gutter={[16, 16]}>
                <Col xs={24} sm={12} md={8}>
                    <Card><Statistic title="系统用户数" value={overview.usersCount} prefix={<Users size={18} />} /></Card>
                </Col>
                <Col xs={24} sm={12} md={8}>
                    <Card><Statistic title="密钥总量" value={overview.keysCount} prefix={<KeyRound size={18} />} /></Card>
                </Col>
                <Col xs={24} sm={12} md={8}>
                    <Card><Statistic title="24小时日志" value={overview.logsLast24h} prefix={<Activity size={18} />} /></Card>
                </Col>
                <Col xs={24} sm={12} md={8}>
                    <Card><Statistic title="待审批申请" value={overview.pendingAccessRequests} prefix={<AlertTriangle size={18} />} /></Card>
                </Col>
                <Col xs={24} sm={12} md={8}>
                    <Card><Statistic title="活跃密钥" value={overview.activeKeys} /></Card>
                </Col>
                <Col xs={24} sm={12} md={8}>
                    <Card><Statistic title="非活跃密钥" value={overview.inactiveKeys} /></Card>
                </Col>
                <Col xs={24} sm={12} md={8}>
                    <Card><Statistic title="已过期密钥" value={overview.expiredKeys} prefix={<AlertTriangle size={18} />} /></Card>
                </Col>
            </Row>

            <Tabs
                items={[
                    {
                        key: 'users',
                        label: '用户管理',
                        children: (
                            <Card className="shadow-sm">
                                <Space className="mb-5" wrap>
                                    <Form form={filterForm} layout="inline">
                                        <Form.Item name="q" label="用户名">
                                            <Input placeholder="按用户名搜索" allowClear className="w-56" />
                                        </Form.Item>
                                        <Form.Item name="role" label="角色">
                                            <Select
                                                allowClear
                                                className="w-40"
                                                options={ROLE_OPTIONS.map(r => ({ value: r, label: r }))}
                                            />
                                        </Form.Item>
                                    </Form>
                                    <Button type="primary" onClick={handleFilterUsers}>筛选</Button>
                                    <Button onClick={handleResetUserFilter}>重置</Button>
                                    <Button icon={<Plus size={16} />} onClick={() => setIsCreateUserOpen(true)}>新增用户</Button>
                                </Space>
                                <Table
                                    rowKey="id"
                                    loading={loading}
                                    columns={userColumns}
                                    dataSource={users}
                                    pagination={{ pageSize: 10 }}
                                />
                            </Card>
                        ),
                    },
                    {
                        key: 'risks',
                        label: '风险中心',
                        children: (
                            <div className="space-y-4">
                                <Alert type="warning" showIcon message={`角色分布: ${roleSummary || '暂无数据'}`} />
                                <Alert type="info" showIcon message={`近7天操作分布: ${actionSummary || '暂无数据'}`} />
                                <Row gutter={[16, 16]}>
                                    <Col xs={24} lg={12}>
                                        <Card title="已过期密钥" className="shadow-sm">
                                            <Table
                                                rowKey="id"
                                                pagination={false}
                                                size="small"
                                                dataSource={risks.expiredKeys}
                                                columns={[
                                                    { title: '名称', dataIndex: 'name', key: 'name' },
                                                    { title: '类型', dataIndex: 'type', key: 'type', render: (v: string) => <Tag color="red">{v}</Tag> },
                                                    { title: '过期时间', dataIndex: 'expiresAt', key: 'expiresAt', render: (v: string) => (v ? new Date(v).toLocaleString() : '-') },
                                                ]}
                                            />
                                        </Card>
                                    </Col>
                                    <Col xs={24} lg={12}>
                                        <Card title="7天内到期密钥" className="shadow-sm">
                                            <Table
                                                rowKey="id"
                                                pagination={false}
                                                size="small"
                                                dataSource={risks.expiringSoonKeys}
                                                columns={[
                                                    { title: '名称', dataIndex: 'name', key: 'name' },
                                                    { title: '类型', dataIndex: 'type', key: 'type', render: (v: string) => <Tag color="orange">{v}</Tag> },
                                                    { title: '到期时间', dataIndex: 'expiresAt', key: 'expiresAt', render: (v: string) => (v ? new Date(v).toLocaleString() : '-') },
                                                ]}
                                            />
                                        </Card>
                                    </Col>
                                    <Col xs={24} lg={12}>
                                        <Card title="非活跃密钥" className="shadow-sm">
                                            <Table
                                                rowKey="id"
                                                pagination={false}
                                                size="small"
                                                dataSource={risks.inactiveKeys}
                                                columns={[
                                                    { title: '名称', dataIndex: 'name', key: 'name' },
                                                    { title: '类型', dataIndex: 'type', key: 'type' },
                                                    { title: '更新时间', dataIndex: 'updatedAt', key: 'updatedAt', render: (v: string) => new Date(v).toLocaleString() },
                                                ]}
                                            />
                                        </Card>
                                    </Col>
                                    <Col xs={24} lg={12}>
                                        <Card title="30天高频访问密钥" className="shadow-sm">
                                            <Table
                                                rowKey="keyId"
                                                pagination={false}
                                                size="small"
                                                dataSource={risks.topAccessedKeys}
                                                columns={[
                                                    { title: '名称', dataIndex: 'keyName', key: 'keyName' },
                                                    { title: '类型', dataIndex: 'type', key: 'type' },
                                                    { title: '访问次数', dataIndex: 'accessCount', key: 'accessCount' },
                                                ]}
                                            />
                                        </Card>
                                    </Col>
                                </Row>
                            </div>
                        ),
                    },
                    {
                        key: 'runtime',
                        label: '运行状态',
                        children: (
                            <Card className="shadow-sm">
                                <Descriptions column={1} bordered>
                                    <Descriptions.Item label="服务">{runtime?.service || '-'}</Descriptions.Item>
                                    <Descriptions.Item label="数据库健康状态">
                                        {runtime?.dbHealthy ? <Tag color="green">HEALTHY</Tag> : <Tag color="red">UNHEALTHY</Tag>}
                                    </Descriptions.Item>
                                    <Descriptions.Item label="服务运行时长">
                                        {typeof runtime?.uptimeSeconds === 'number' ? `${runtime.uptimeSeconds}s` : '-'}
                                    </Descriptions.Item>
                                    <Descriptions.Item label="Node 版本">{runtime?.nodeVersion || '-'}</Descriptions.Item>
                                    <Descriptions.Item label="检查时间">
                                        {runtime?.timestamp ? new Date(runtime.timestamp).toLocaleString() : '-'}
                                    </Descriptions.Item>
                                </Descriptions>
                            </Card>
                        ),
                    },
                ]}
            />

            <Modal
                title="新增系统用户"
                open={isCreateUserOpen}
                onCancel={() => {
                    setIsCreateUserOpen(false);
                    createForm.resetFields();
                }}
                footer={null}
            >
                <Form form={createForm} layout="vertical" onFinish={handleCreateUser}>
                    <Form.Item name="username" label="用户名" rules={[{ required: true, message: '请输入用户名' }]}>
                        <Input />
                    </Form.Item>
                    <Form.Item name="password" label="初始密码" rules={[{ required: true, message: '请输入密码' }, { min: 6, message: '至少6位' }]}>
                        <Input.Password />
                    </Form.Item>
                    <Form.Item name="role" label="角色" initialValue="DEV" rules={[{ required: true, message: '请选择角色' }]}>
                        <Select options={ROLE_OPTIONS.map(r => ({ value: r, label: r }))} />
                    </Form.Item>
                    <Form.Item>
                        <Button type="primary" htmlType="submit" block>创建用户</Button>
                    </Form.Item>
                </Form>
            </Modal>

            <Modal
                title={`重置密码: ${targetUser?.username || ''}`}
                open={isResetPasswordOpen}
                onCancel={() => {
                    setIsResetPasswordOpen(false);
                    setTargetUser(null);
                    resetForm.resetFields();
                }}
                footer={null}
            >
                <Form form={resetForm} layout="vertical" onFinish={handleResetPassword}>
                    <Form.Item name="newPassword" label="新密码" rules={[{ required: true, message: '请输入新密码' }, { min: 8, message: '至少8位' }]}>
                        <Input.Password />
                    </Form.Item>
                    <Form.Item>
                        <Button type="primary" htmlType="submit" block>确认重置</Button>
                    </Form.Item>
                </Form>
            </Modal>
        </div>
    );
};

export default Admin;
