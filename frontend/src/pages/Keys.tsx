import React, { useState, useEffect } from 'react';
import { Table, Button, Space, Tag, Modal, Form, Input, Select, message, Descriptions } from 'antd';
import { Plus, Eye, Trash2, Key as KeyIcon } from 'lucide-react';
import { keyApi } from '../services/api';

const Keys: React.FC = () => {
    const [keys, setKeys] = useState([]);
    const [loading, setLoading] = useState(true);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [form] = Form.useForm();

    // For viewing key value
    const [viewKey, setViewKey] = useState<any>(null);
    const [isViewOpen, setIsViewOpen] = useState(false);

    const fetchKeys = async () => {
        setLoading(true);
        try {
            const { data } = await keyApi.list();
            setKeys(data);
        } catch (error) {
            message.error('获取密钥列表失败');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchKeys();
    }, []);

    const handleCreate = async (values: any) => {
        try {
            await keyApi.create(values);
            message.success('密钥创建成功');
            setIsModalOpen(false);
            form.resetFields();
            fetchKeys();
        } catch (error) {
            message.error('创建密钥失败');
        }
    };

    const handleView = async (id: number) => {
        try {
            message.loading({ content: '正在解密...', key: 'decrypting' });
            const { data } = await keyApi.get(id);
            message.success({ content: '解密成功', key: 'decrypting' });
            setViewKey(data);
            setIsViewOpen(true);
        } catch (error) {
            message.error({ content: '查看失败', key: 'decrypting' });
        }
    };

    const handleDelete = (record: any) => {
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
                    fetchKeys();
                } catch (error) {
                    message.error('删除失败');
                }
            },
        });
    };

    const columns = [
        { title: '密钥名称', dataIndex: 'name', key: 'name' },
        { title: '类型', dataIndex: 'type', key: 'type', render: (t: string) => <Tag color="blue">{t}</Tag> },
        { title: '状态', dataIndex: 'status', key: 'status', render: (s: string) => <Tag color={s === 'ACTIVE' ? 'green' : 'red'}>{s}</Tag> },
        { title: '创建人', dataIndex: ['creator', 'username'], key: 'creator' },
        { title: '创建时间', dataIndex: 'createdAt', key: 'createdAt', render: (t: string) => new Date(t).toLocaleString() },
        {
            title: '操作',
            key: 'action',
            render: (_: any, record: any) => (
                <Space size="middle">
                    <Button type="text" icon={<Eye size={16} />} onClick={() => handleView(record.id)}>查看</Button>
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
                    <p className="text-gray-500">管理、存储和轮换您的敏感密钥。</p>
                </div>
                <Button type="primary" icon={<Plus size={16} />} onClick={() => setIsModalOpen(true)}>
                    新增密钥
                </Button>
            </div>

            <Table columns={columns} dataSource={keys} loading={loading} rowKey="id" className="shadow-sm" />

            {/* Create Modal */}
            <Modal
                title="新增密钥"
                open={isModalOpen}
                onCancel={() => setIsModalOpen(false)}
                footer={null}
            >
                <Form form={form} layout="vertical" onFinish={handleCreate}>
                    <Form.Item name="name" label="名称" rules={[{ required: true }]}>
                        <Input placeholder="例如: db-prod-password" />
                    </Form.Item>
                    <Form.Item name="type" label="类型" rules={[{ required: true }]}>
                        <Select placeholder="选择密钥类型">
                            <Select.Option value="API Key">API Key</Select.Option>
                            <Select.Option value="Secret">Secret</Select.Option>
                            <Select.Option value="Token">Token</Select.Option>
                            <Select.Option value="Password">Password</Select.Option>
                        </Select>
                    </Form.Item>
                    <Form.Item name="value" label="密钥值" rules={[{ required: true }]}>
                        <Input.TextArea placeholder="输入要加密存储的内容" rows={4} />
                    </Form.Item>
                    <Form.Item name="description" label="描述">
                        <Input.TextArea placeholder="可选描述" />
                    </Form.Item>
                    <Form.Item>
                        <Button type="primary" htmlType="submit" block>确认创建</Button>
                    </Form.Item>
                </Form>
            </Modal>

            {/* View Modal */}
            <Modal
                title="查看密钥详情"
                open={isViewOpen}
                onCancel={() => setIsViewOpen(false)}
                footer={[<Button key="close" onClick={() => setIsViewOpen(false)}>关闭</Button>]}
                width={600}
            >
                {viewKey && (
                    <Descriptions column={1} bordered>
                        <Descriptions.Item label="名称">{viewKey.name}</Descriptions.Item>
                        <Descriptions.Item label="类型">{viewKey.type}</Descriptions.Item>
                        <Descriptions.Item label="已加密内容">
                            <div className="bg-gray-100 p-4 rounded font-mono break-all line-clamp-2">{viewKey.value}</div>
                        </Descriptions.Item>
                        <Descriptions.Item label="解密值">
                            <div className="bg-blue-50 p-4 rounded font-mono break-all text-blue-700 font-bold">{viewKey.value}</div>
                        </Descriptions.Item>
                        <Descriptions.Item label="备注">{viewKey.description || '-'}</Descriptions.Item>
                    </Descriptions>
                )}
            </Modal>
        </div>
    );
};

export default Keys;
