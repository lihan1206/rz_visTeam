import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Keys from './pages/Keys';
import Logs from './pages/Logs';
import Admin from './pages/Admin';
import AccessRequests from './pages/AccessRequests';
import Approvals from './pages/Approvals';
import Layout from './components/Layout';
import { getStoredUser } from './services/api';

const App: React.FC = () => {
    const isAuthenticated = !!localStorage.getItem('token');
    const user = getStoredUser();
    const canViewLogs = user?.role === 'ADMIN' || user?.role === 'AUDITOR';
    const canViewAdmin = user?.role === 'ADMIN';
    const canViewApprovals = user?.role === 'ADMIN';

    return (
        <BrowserRouter>
            <Routes>
                <Route path="/login" element={<Login />} />
                <Route
                    path="/"
                    element={isAuthenticated ? <Layout /> : <Navigate to="/login" />}
                >
                    <Route index element={<Dashboard />} />
                    <Route path="keys" element={<Keys />} />
                    <Route path="requests" element={<AccessRequests />} />
                    <Route path="approvals" element={canViewApprovals ? <Approvals /> : <Navigate to="/" replace />} />
                    <Route path="logs" element={canViewLogs ? <Logs /> : <Navigate to="/" replace />} />
                    <Route path="admin" element={canViewAdmin ? <Admin /> : <Navigate to="/" replace />} />
                </Route>
            </Routes>
        </BrowserRouter>
    );
};

export default App;
