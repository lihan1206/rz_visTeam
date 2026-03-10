import React, { useEffect, useState } from 'react';
import { Button, Card, Form, Input, Modal, Select, Space, Table, Tag, message } from 'antd';
import { CheckCircle2, RefreshCw, XCircle } from 'lucide-react';
import { accessApi, type AccessRequestItem } from '../services/api';

const statusColor = (status: AccessRequestItem['status']) => {
    if (status === 'APPROVED') return 'green';
    if (status === 'REJECTED') return 'red';
    return 'gold';
};

const Approvals: React.FC = () => {
    const [pending, setPending] = useState<AccessRequestItem[]>([]);
    const [allRows, setAllRows] = useState<AccessRequestItem[]>([]);
    const [loading, setLoading] = useState(false);
    const [filterStatus, setFilterStatus] = useState<string | undefined>(undefined);
    const [reviewTarget, setReviewTarget] = useState<AccessRequestItem | null>(null);
    const [reviewStatus, setReviewStatus] = useState<'APPROVED' | 'REJECTED'>('APPROVED');
    const [reviewOpen, setReviewOpen] = useState(false);
    const [reviewForm] = Form.useForm();

    const fetchData = async () => {
        setLoading(true);
        try {
            const [pendingRes, allRes] = await Promise.all([
                accessApi.pending(),
                accessApi.all(filterStatus ? { status: filterStatus } : undefined),
            ]);
            setPending(pendingRes.data);
            setAllRows(allRes.data);
        } catch (error: any) {
            message.error(error.response?.data?.message || '加载审批数据失败');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchData();
    }, [filterStatus]);

    const openReview = (row: AccessRequestItem, status: 'APPROVED' | 'REJECTED') => {
        setReviewTarget(row);
        setReviewStatus(status);
        reviewForm.setFieldsValue({
            approvedHours: 24,
            reviewNote: '',
        });
        setReviewOpen(true);
    };

    const submitReview = async (values: any) => {
        if (!reviewTarget) return;
        try {
            await accessApi.review(reviewTarget.id, {
                status: reviewStatus,
                reviewNote: values.reviewNote,
                approvedHours: reviewStatus === 'APPROVED' ? Number(values.approvedHours || 24) : undefined,
            });
            message.success('审批完成');
            setReviewOpen(false);
            setReviewTarget(null);
            reviewForm.resetFields();
            fetchData();
        } catch (error: any) {
            message.error(error.response?.data?.message || '审批失败');
        }
    };

    const pendingColumns = [
        { title: '申请ID', dataIndex: 'id', key: 'id' },
        { title: '申请人', dataIndex: ['requester', 'username'], key: 'requester' },
        { title: '密钥', dataIndex: ['key', 'name'], key: 'key' },
        { title: '类型', dataIndex: ['key', 'type'], key: 'type' },
        { title: '申请原因', dataIndex: 'reason', key: 'reason', render: (v: string) => v || '-' },
        { title: '申请时间', dataIndex: 'createdAt', key: 'createdAt', render: (v: string) => new Date(v).toLocaleString() },
        {
            title: '审批',
            key: 'actions',
            render: (_: any, row: AccessRequestItem) => (
                <Space>
                    <Button type="primary" icon={<CheckCircle2 size={16} />} onClick={() => openReview(row, 'APPROVED')}>
                        批准
                    </Button>
                    <Button danger icon={<XCircle size={16} />} onClick={() => openReview(row, 'REJECTED')}>
                        拒绝
                    </Button>
                </Space>
            ),
        },
    ];

    const allColumns = [
        { title: '申请ID', dataIndex: 'id', key: 'id' },
        { title: '申请人', dataIndex: ['requester', 'username'], key: 'requester' },
        { title: '密钥', dataIndex: ['key', 'name'], key: 'key' },
        {
            title: '状态',
            dataIndex: 'status',
            key: 'status',
            render: (v: AccessRequestItem['status']) => <Tag color={statusColor(v)}>{v}</Tag>,
        },
        { title: '审批人', dataIndex: ['reviewer', 'username'], key: 'reviewer', render: (v: string) => v || '-' },
        { title: '授权截止', dataIndex: 'approvedUntil', key: 'approvedUntil', render: (v: string) => (v ? new Date(v).toLocaleString() : '-') },
        { title: '审批备注', dataIndex: 'reviewNote', key: 'reviewNote', render: (v: string) => v || '-' },
        { title: '更新时间', dataIndex: 'updatedAt', key: 'updatedAt', render: (v: string) => new Date(v).toLocaleString() },
    ];

    return (
        <div className="space-y-6">
            <div>
                <h2 className="text-2xl font-bold">审批中心</h2>
                <p className="text-gray-500">集中处理开发人员对密钥明文的访问申请，支持时效授权与审计留痕。</p>
            </div>

            <Card
                title="待审批申请"
                extra={<Button icon={<RefreshCw size={16} />} onClick={fetchData}>刷新</Button>}
                className="shadow-sm"
            >
                <Table rowKey="id" loading={loading} dataSource={pending} columns={pendingColumns} pagination={{ pageSize: 8 }} />
            </Card>

            <Card
                title="审批历史"
                className="shadow-sm"
                extra={
                    <Space>
                        <Select
                            allowClear
                            className="w-40"
                            placeholder="状态筛选"
                            value={filterStatus}
                            onChange={setFilterStatus}
                            options={[
                                { value: 'PENDING', label: 'PENDING' },
                                { value: 'APPROVED', label: 'APPROVED' },
                                { value: 'REJECTED', label: 'REJECTED' },
                            ]}
                        />
                        <Button icon={<RefreshCw size={16} />} onClick={fetchData}>刷新</Button>
                    </Space>
                }
            >
                <Table rowKey="id" loading={loading} dataSource={allRows} columns={allColumns} pagination={{ pageSize: 10 }} />
            </Card>

            <Modal
                title={`${reviewStatus === 'APPROVED' ? '批准' : '拒绝'}访问申请`}
                open={reviewOpen}
                onCancel={() => {
                    setReviewOpen(false);
                    setReviewTarget(null);
                    reviewForm.resetFields();
                }}
                footer={null}
            >
                <Form form={reviewForm} layout="vertical" onFinish={submitReview}>
                    {reviewStatus === 'APPROVED' ? (
                        <Form.Item name="approvedHours" label="授权有效时长（小时）" rules={[{ required: true, message: '请输入授权时长' }]}>
                            <Input type="number" min={1} />
                        </Form.Item>
                    ) : null}
                    <Form.Item name="reviewNote" label="审批备注">
                        <Input.TextArea rows={3} placeholder="请输入审批意见" />
                    </Form.Item>
                    <Form.Item>
                        <Button type="primary" htmlType="submit" block>
                            确认{reviewStatus === 'APPROVED' ? '批准' : '拒绝'}
                        </Button>
                    </Form.Item>
                </Form>
            </Modal>
        </div>
    );
};

export default Approvals;
