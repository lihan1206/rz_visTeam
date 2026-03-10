import React, { useEffect, useState } from 'react';
import { Table, Button, Space, Tag, Modal, Form, Input, Select, message, Descriptions, Card } from 'antd';
import { Plus, Eye, Trash2, Key as KeyIcon, Pencil, RefreshCw, ClipboardCopy, History } from 'lucide-react';
import { keyApi, type SecretKeyItem, type KeyStatus } from '../services/api';
import { useNavigate } from 'react-router-dom';

const KEY_TYPES = ['API Key', 'Secret', 'Token', 'Password', 'Certificate'] as const;
const STATUS_OPTIONS: KeyStatus[] = ['ACTIVE', 'INACTIVE', 'EXPIRED'];

const toDateTimeLocal = (value?: string | null): string | undefined => {
    if (!value) return undefined;
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return undefined;
    const offsetMs = date.getTimezoneOffset() * 60 * 1000;
    return new Date(date.getTime() - offsetMs).toISOString().slice(0, 16);
};

const normalizeDateToIso = (value?: string | null): string | null => {
    if (!value) return null;
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date.toISOString();
};

const statusColor = (status: KeyStatus) => {
    if (status === 'ACTIVE') return 'green';
    if (status === 'INACTIVE') return 'orange';
    return 'red';
};

const Keys: React.FC = () => {
    const navigate = useNavigate();
    const [keys, setKeys] = useState<SecretKeyItem[]>([]);
    const [loading, setLoading] = useState(true);
    const [isCreateOpen, setIsCreateOpen] = useState(false);
    const [isEditOpen, setIsEditOpen] = useState(false);
    const [isRotateOpen, setIsRotateOpen] = useState(false);
    const [isHistoryOpen, setIsHistoryOpen] = useState(false);
    const [history, setHistory] = useState<any[]>([]);
    const [currentKey, setCurrentKey] = useState<SecretKeyItem | null>(null);
    const [viewKey, setViewKey] = useState<any>(null);
    const [isViewOpen, setIsViewOpen] = useState(false);

    const [filterForm] = Form.useForm();
    const [createForm] = Form.useForm();
    const [editForm] = Form.useForm();
    const [rotateForm] = Form.useForm();

    const fetchKeys = async (params?: Record<string, unknown>) => {
        setLoading(true);
        try {
            const { data } = await keyApi.list(params);
            setKeys(data);
        } catch {
            message.error('获取密钥列表失败');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchKeys();
    }, []);

    const handleFilter = async () => {
        const values = filterForm.getFieldsValue();
        const params: Record<string, unknown> = {
            q: values.q || undefined,
            type: values.type || undefined,
            status: values.status || undefined,
            creator: values.creator || undefined,
            expiringInDays: values.expiringInDays || undefined,
        };
        await fetchKeys(params);
    };

    const handleResetFilter = async () => {
        filterForm.resetFields();
        await fetchKeys();
    };

    const handleCreate = async (values: any) => {
        try {
            await keyApi.create({
                ...values,
                expiresAt: normalizeDateToIso(values.expiresAt),
            });
            message.success('密钥创建成功');
            setIsCreateOpen(false);
            createForm.resetFields();
            handleFilter();
        } catch (error: any) {
            message.error(error.response?.data?.message || '创建密钥失败');
        }
    };

    const openEdit = (key: SecretKeyItem) => {
        setCurrentKey(key);
        editForm.setFieldsValue({
            name: key.name,
            type: key.type,
            description: key.description || '',
            status: key.status,
            expiresAt: toDateTimeLocal(key.expiresAt),
        });
        setIsEditOpen(true);
    };

    const handleEdit = async (values: any) => {
        if (!currentKey) return;
        try {
            await keyApi.update(currentKey.id, {
                ...values,
                expiresAt: values.expiresAt ? normalizeDateToIso(values.expiresAt) : null,
            });
            message.success('密钥更新成功');
            setIsEditOpen(false);
            setCurrentKey(null);
            handleFilter();
        } catch (error: any) {
            message.error(error.response?.data?.message || '更新密钥失败');
        }
    };

    const openRotate = (key: SecretKeyItem) => {
        setCurrentKey(key);
        rotateForm.setFieldsValue({
            expiresAt: toDateTimeLocal(key.expiresAt),
        });
        setIsRotateOpen(true);
    };

    const handleRotate = async (values: any) => {
        if (!currentKey) return;
        try {
            await keyApi.rotate(currentKey.id, {
                value: values.value,
                reason: values.reason,
                expiresAt: values.expiresAt ? normalizeDateToIso(values.expiresAt) : undefined,
            });
            message.success('密钥轮换成功');
            setIsRotateOpen(false);
            rotateForm.resetFields();
            setCurrentKey(null);
            handleFilter();
        } catch (error: any) {
            message.error(error.response?.data?.message || '轮换失败');
        }
    };

    const handleView = async (record: SecretKeyItem) => {
        try {
            message.loading({ content: '正在解密...', key: 'decrypting' });
            const { data } = await keyApi.get(record.id);
            message.success({ content: '解密成功', key: 'decrypting' });
            setViewKey(data);
            setIsViewOpen(true);
        } catch (error: any) {
            if (error.response?.status === 403) {
                message.warning({ content: '当前无权限查看明文，请先提交访问申请', key: 'decrypting' });
                Modal.confirm({
                    title: '需要访问申请',
                    content: `密钥 "${record.name}" 需要审批授权后才能查看明文，是否跳转到访问申请页面？`,
                    okText: '去申请',
                    cancelText: '取消',
                    onOk: () => navigate('/requests', { state: { keyId: record.id } }),
                });
                return;
            }
            message.error({ content: '查看失败', key: 'decrypting' });
        }
    };

    const handleCopy = async (text: string) => {
        try {
            await navigator.clipboard.writeText(text);
            message.success('已复制到剪贴板');
        } catch {
            message.error('复制失败');
        }
    };

    const handleOpenHistory = async (key: SecretKeyItem) => {
        try {
            const { data } = await keyApi.history(key.id);
            setHistory(data);
            setCurrentKey(key);
            setIsHistoryOpen(true);
        } catch {
            message.error('获取密钥历史失败');
        }
    };

    const handleDelete = (record: SecretKeyItem) => {
        Modal.confirm({
            title: '确认删除密钥？',
            content: `您确定要删除密钥 "${record.name}" 吗？此操作不可撤销。`,
            okText: '确认删除',
            okType: 'danger',
            cancelText: '取消',
            onOk: async () => {
                try {
                    await keyApi.delete(record.id);
                    message.success('密钥已删除');
                    handleFilter();
                } catch {
                    message.error('删除失败');
                }
            },
        });
    };

    const columns = [
        { title: '密钥名称', dataIndex: 'name', key: 'name' },
        { title: '类型', dataIndex: 'type', key: 'type', render: (t: string) => <Tag color="blue">{t}</Tag> },
        {
            title: '状态',
            dataIndex: 'status',
            key: 'status',
            render: (_: string, r: SecretKeyItem) => (
                <Space>
                    <Tag color={statusColor(r.status)}>{r.status}</Tag>
                    {r.isExpiringSoon ? <Tag color="orange">即将过期</Tag> : null}
                </Space>
            ),
        },
        {
            title: '过期时间',
            dataIndex: 'expiresAt',
            key: 'expiresAt',
            render: (t: string | null) => (t ? new Date(t).toLocaleString() : '-'),
        },
        { title: '创建人', dataIndex: ['creator', 'username'], key: 'creator' },
        { title: '更新时间', dataIndex: 'updatedAt', key: 'updatedAt', render: (t: string) => new Date(t).toLocaleString() },
        {
            title: '操作',
            key: 'action',
            render: (_: any, record: SecretKeyItem) => (
                <Space size="small" wrap>
                    <Button type="text" icon={<Eye size={16} />} onClick={() => handleView(record)}>查看</Button>
                    <Button type="text" icon={<Pencil size={16} />} onClick={() => openEdit(record)}>编辑</Button>
                    <Button type="text" icon={<RefreshCw size={16} />} onClick={() => openRotate(record)}>轮换</Button>
                    <Button type="text" icon={<History size={16} />} onClick={() => handleOpenHistory(record)}>历史</Button>
                    <Button type="text" danger icon={<Trash2 size={16} />} onClick={() => handleDelete(record)}>删除</Button>
                </Space>
            ),
        },
    ];

    return (
        <div className="space-y-6">
            <div className="flex justify-between items-center">
                <div>
                    <h2 className="text-2xl font-bold flex items-center gap-2">
                        <KeyIcon size={24} /> 密钥管理
                    </h2>
                    <p className="text-gray-500">支持密钥检索、到期策略、轮换和审计追踪。</p>
                </div>
                <Button type="primary" icon={<Plus size={16} />} onClick={() => setIsCreateOpen(true)}>
                    新增密钥
                </Button>
            </div>

            <Card className="shadow-sm">
                <Form form={filterForm} layout="inline">
                    <Form.Item name="q" label="关键词">
                        <Input placeholder="名称/类型/描述" className="w-56" allowClear />
                    </Form.Item>
                    <Form.Item name="type" label="类型">
                        <Select placeholder="全部" className="w-40" allowClear options={KEY_TYPES.map(v => ({ value: v, label: v }))} />
                    </Form.Item>
                    <Form.Item name="status" label="状态">
                        <Select placeholder="全部" className="w-36" allowClear options={STATUS_OPTIONS.map(v => ({ value: v, label: v }))} />
                    </Form.Item>
                    <Form.Item name="creator" label="创建人">
                        <Input placeholder="用户名" className="w-40" allowClear />
                    </Form.Item>
                    <Form.Item name="expiringInDays" label="到期窗口">
                        <Select
                            placeholder="全部"
                            className="w-40"
                            allowClear
                            options={[
                                { value: 7, label: '7天内' },
                                { value: 30, label: '30天内' },
                                { value: 90, label: '90天内' },
                            ]}
                        />
                    </Form.Item>
                    <Form.Item>
                        <Space>
                            <Button type="primary" onClick={handleFilter}>筛选</Button>
                            <Button onClick={handleResetFilter}>重置</Button>
                        </Space>
                    </Form.Item>
                </Form>
            </Card>

            <Table columns={columns} dataSource={keys} loading={loading} rowKey="id" className="shadow-sm" />

            <Modal
                title="新增密钥"
                open={isCreateOpen}
                onCancel={() => setIsCreateOpen(false)}
                footer={null}
            >
                <Form form={createForm} layout="vertical" onFinish={handleCreate}>
                    <Form.Item name="name" label="名称" rules={[{ required: true, message: '请输入名称' }]}>
                        <Input placeholder="例如: db-prod-password" />
                    </Form.Item>
                    <Form.Item name="type" label="类型" rules={[{ required: true, message: '请选择类型' }]}>
                        <Select placeholder="选择密钥类型" options={KEY_TYPES.map(v => ({ value: v, label: v }))} />
                    </Form.Item>
                    <Form.Item name="value" label="密钥值" rules={[{ required: true, message: '请输入密钥值' }]}>
                        <Input.TextArea placeholder="输入要加密存储的内容" rows={4} />
                    </Form.Item>
                    <Form.Item name="expiresAt" label="过期时间">
                        <Input type="datetime-local" />
                    </Form.Item>
                    <Form.Item name="description" label="描述">
                        <Input.TextArea placeholder="可选描述" />
                    </Form.Item>
                    <Form.Item>
                        <Button type="primary" htmlType="submit" block>确认创建</Button>
                    </Form.Item>
                </Form>
            </Modal>

            <Modal
                title={`编辑密钥: ${currentKey?.name || ''}`}
                open={isEditOpen}
                onCancel={() => {
                    setIsEditOpen(false);
                    setCurrentKey(null);
                }}
                footer={null}
            >
                <Form form={editForm} layout="vertical" onFinish={handleEdit}>
                    <Form.Item name="name" label="名称" rules={[{ required: true, message: '请输入名称' }]}>
                        <Input />
                    </Form.Item>
                    <Form.Item name="type" label="类型" rules={[{ required: true, message: '请选择类型' }]}>
                        <Select options={KEY_TYPES.map(v => ({ value: v, label: v }))} />
                    </Form.Item>
                    <Form.Item name="status" label="状态" rules={[{ required: true, message: '请选择状态' }]}>
                        <Select options={STATUS_OPTIONS.map(v => ({ value: v, label: v }))} />
                    </Form.Item>
                    <Form.Item name="expiresAt" label="过期时间">
                        <Input type="datetime-local" />
                    </Form.Item>
                    <Form.Item name="description" label="描述">
                        <Input.TextArea rows={3} />
                    </Form.Item>
                    <Form.Item>
                        <Button type="primary" htmlType="submit" block>保存更新</Button>
                    </Form.Item>
                </Form>
            </Modal>

            <Modal
                title={`轮换密钥: ${currentKey?.name || ''}`}
                open={isRotateOpen}
                onCancel={() => {
                    setIsRotateOpen(false);
                    setCurrentKey(null);
                    rotateForm.resetFields();
                }}
                footer={null}
            >
                <Form form={rotateForm} layout="vertical" onFinish={handleRotate}>
                    <Form.Item name="value" label="新密钥值" rules={[{ required: true, message: '请输入新密钥值' }]}>
                        <Input.TextArea rows={4} />
                    </Form.Item>
                    <Form.Item name="reason" label="轮换原因">
                        <Input placeholder="例如: 例行安全轮换 / 凭据泄露风险" />
                    </Form.Item>
                    <Form.Item name="expiresAt" label="新的过期时间">
                        <Input type="datetime-local" />
                    </Form.Item>
                    <Form.Item>
                        <Button type="primary" htmlType="submit" block>确认轮换</Button>
                    </Form.Item>
                </Form>
            </Modal>

            <Modal
                title="查看密钥详情"
                open={isViewOpen}
                onCancel={() => {
                    setIsViewOpen(false);
                    setViewKey(null);
                }}
                footer={[<Button key="close" onClick={() => setIsViewOpen(false)}>关闭</Button>]}
                width={680}
            >
                {viewKey && (
                    <Descriptions column={1} bordered>
                        <Descriptions.Item label="名称">{viewKey.name}</Descriptions.Item>
                        <Descriptions.Item label="类型">{viewKey.type}</Descriptions.Item>
                        <Descriptions.Item label="解密值">
                            <Space className="w-full" direction="vertical">
                                <Input.TextArea value={viewKey.value} readOnly autoSize={{ minRows: 4, maxRows: 8 }} />
                                <Button icon={<ClipboardCopy size={16} />} onClick={() => handleCopy(viewKey.value)}>
                                    复制明文
                                </Button>
                            </Space>
                        </Descriptions.Item>
                        <Descriptions.Item label="状态">
                            <Tag color={statusColor(viewKey.status)}>{viewKey.status}</Tag>
                        </Descriptions.Item>
                        <Descriptions.Item label="过期时间">
                            {viewKey.expiresAt ? new Date(viewKey.expiresAt).toLocaleString() : '-'}
                        </Descriptions.Item>
                        <Descriptions.Item label="备注">{viewKey.description || '-'}</Descriptions.Item>
                    </Descriptions>
                )}
            </Modal>

            <Modal
                title={`密钥历史: ${currentKey?.name || ''}`}
                open={isHistoryOpen}
                onCancel={() => {
                    setIsHistoryOpen(false);
                    setHistory([]);
                    setCurrentKey(null);
                }}
                footer={[<Button key="close" onClick={() => setIsHistoryOpen(false)}>关闭</Button>]}
                width={760}
            >
                <Table
                    rowKey="id"
                    dataSource={history}
                    pagination={false}
                    columns={[
                        { title: '时间', dataIndex: 'timestamp', key: 'timestamp', render: (t: string) => new Date(t).toLocaleString() },
                        { title: '操作', dataIndex: 'action', key: 'action' },
                        { title: '用户', dataIndex: ['user', 'username'], key: 'user' },
                        { title: '详情', dataIndex: 'details', key: 'details' },
                    ]}
                />
            </Modal>
        </div>
    );
};

export default Keys;
