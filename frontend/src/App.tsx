import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Keys from './pages/Keys';
import Logs from './pages/Logs';
import Layout from './components/Layout';

const App: React.FC = () => {
    const isAuthenticated = !!localStorage.getItem('token');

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
                    <Route path="logs" element={<Logs />} />
                </Route>
            </Routes>
        </BrowserRouter>
    );
};

export default App;
