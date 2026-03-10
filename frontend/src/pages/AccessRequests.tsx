import React, { useEffect, useState } from 'react';
import { Button, Card, Form, Input, Select, Space, Table, Tag, message } from 'antd';
import { Send, RefreshCw } from 'lucide-react';
import { accessApi, keyApi, type AccessRequestItem, type SecretKeyItem } from '../services/api';
import { useLocation } from 'react-router-dom';

const statusColor = (status: AccessRequestItem['status']) => {
    if (status === 'APPROVED') return 'green';
    if (status === 'REJECTED') return 'red';
    return 'gold';
};

const AccessRequests: React.FC = () => {
    const location = useLocation();
    const prefilledKeyId = (location.state as any)?.keyId as number | undefined;
    const [keys, setKeys] = useState<SecretKeyItem[]>([]);
    const [requests, setRequests] = useState<AccessRequestItem[]>([]);
    const [loading, setLoading] = useState(false);
    const [form] = Form.useForm();

    const fetchData = async () => {
        setLoading(true);
        try {
            const [keysRes, mineRes] = await Promise.all([
                keyApi.list(),
                accessApi.mine(),
            ]);
            setKeys(keysRes.data);
            setRequests(mineRes.data);
            if (prefilledKeyId) {
                form.setFieldValue('keyId', prefilledKeyId);
            }
        } catch (error: any) {
            message.error(error.response?.data?.message || '加载访问申请数据失败');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchData();
    }, [prefilledKeyId]);

    const handleCreate = async (values: any) => {
        try {
            await accessApi.create({
                keyId: values.keyId,
                reason: values.reason,
            });
            message.success('访问申请已提交');
            form.resetFields();
            fetchData();
        } catch (error: any) {
            message.error(error.response?.data?.message || '提交访问申请失败');
        }
    };

    return (
        <div className="space-y-6">
            <div>
                <h2 className="text-2xl font-bold">访问申请</h2>
                <p className="text-gray-500">无权限查看密钥明文时，请在此提交申请，由管理员审批后获取临时访问权限。</p>
            </div>

            <Card title="新建申请" className="shadow-sm">
                <Form form={form} layout="vertical" onFinish={handleCreate}>
                    <Form.Item name="keyId" label="申请密钥" rules={[{ required: true, message: '请选择密钥' }]}>
                        <Select
                            showSearch
                            optionFilterProp="label"
                            placeholder="选择密钥"
                            options={keys.map(k => ({ value: k.id, label: `${k.name} (${k.type})` }))}
                        />
                    </Form.Item>
                    <Form.Item name="reason" label="申请原因">
                        <Input.TextArea rows={3} placeholder="请说明业务场景、用途和时效需求" />
                    </Form.Item>
                    <Form.Item>
                        <Button type="primary" htmlType="submit" icon={<Send size={16} />}>
                            提交申请
                        </Button>
                    </Form.Item>
                </Form>
            </Card>

            <Card
                title="我的申请记录"
                extra={<Button icon={<RefreshCw size={16} />} onClick={fetchData}>刷新</Button>}
                className="shadow-sm"
            >
                <Table
                    rowKey="id"
                    loading={loading}
                    dataSource={requests}
                    columns={[
                        { title: '密钥', dataIndex: ['key', 'name'], key: 'keyName' },
                        { title: '类型', dataIndex: ['key', 'type'], key: 'keyType' },
                        {
                            title: '状态',
                            dataIndex: 'status',
                            key: 'status',
                            render: (v: AccessRequestItem['status']) => <Tag color={statusColor(v)}>{v}</Tag>,
                        },
                        { title: '申请原因', dataIndex: 'reason', key: 'reason', render: (v: string) => v || '-' },
                        {
                            title: '授权截止',
                            dataIndex: 'approvedUntil',
                            key: 'approvedUntil',
                            render: (v: string | null) => (v ? new Date(v).toLocaleString() : '-'),
                        },
                        { title: '审批备注', dataIndex: 'reviewNote', key: 'reviewNote', render: (v: string) => v || '-' },
                        { title: '申请时间', dataIndex: 'createdAt', key: 'createdAt', render: (v: string) => new Date(v).toLocaleString() },
                    ]}
                />
            </Card>
        </div>
    );
};

export default AccessRequests;
