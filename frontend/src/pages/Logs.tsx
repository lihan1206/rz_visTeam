import React, { useState, useEffect } from 'react';
import { Table, Card, Tag, Input, Space, Button } from 'antd';
import { Search, RefreshCw } from 'lucide-react';
import { logApi } from '../services/api';

const Logs: React.FC = () => {
    const [logs, setLogs] = useState([]);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState('');

    const fetchLogs = async () => {
        setLoading(true);
        try {
            const { data } = await logApi.list({ user: search });
            setLogs(data);
        } catch (error) {
            console.error(error);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchLogs();
    }, []);

    const columns = [
        { title: '时间', dataIndex: 'timestamp', key: 'timestamp', render: (t: string) => new Date(t).toLocaleString() },
        { title: '用户', dataIndex: ['user', 'username'], key: 'user' },
        {
            title: '操作类型',
            dataIndex: 'action',
            key: 'action',
            render: (a: string) => {
                const colors: any = { CREATE: 'blue', ACCESS: 'green', DELETE: 'red', ROTATE: 'orange' };
                return <Tag color={colors[a] || 'gray'}>{a}</Tag>;
            }
        },
        { title: '涉及密钥', dataIndex: ['key', 'name'], key: 'keyName', render: (n: string) => n || '-' },
        { title: '详细信息', dataIndex: 'details', key: 'details' },
    ];

    return (
        <div className="space-y-6">
            <div className="flex justify-between items-center">
                <div>
                    <h2 className="text-2xl font-bold">审计日志</h2>
                    <p className="text-gray-500">所有操作行为均被系统严格记录，不可篡改。</p>
                </div>
            </div>

            <Card className="shadow-sm">
                <Space className="mb-6">
                    <Input
                        prefix={<Search size={16} className="text-gray-400" />}
                        placeholder="按用户名搜索"
                        value={search}
                        onChange={e => setSearch(e.target.value)}
                        className="w-64"
                    />
                    <Button type="primary" onClick={fetchLogs}>搜索</Button>
                    <Button icon={<RefreshCw size={16} />} onClick={() => { setSearch(''); fetchLogs(); }} />
                </Space>

                <Table columns={columns} dataSource={logs} loading={loading} rowKey="id" />
            </Card>
        </div>
    );
};

export default Logs;
