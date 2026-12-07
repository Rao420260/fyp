import { Routes, Route } from 'react-router-dom'
import { Toaster } from 'react-hot-toast'

import RouteEffects from './components/RouteEffects'
import { ProtectedRoute, RoleGate } from './components/RouteGuards'
import DashboardLayout from './layouts/DashboardLayout'
import Landing from './pages/Landing'
import Login from './pages/Login'
import Signup from './pages/Signup'
import ConnectAccounts from './pages/ConnectAccounts'
import Chatbot from './pages/Chatbot'
import Dashboard from './pages/Dashboard'
import Posts from './pages/Posts'
import CreatePost from './pages/CreatePost'
import Approvals from './pages/Approvals'
import Calendar from './pages/Calendar'
import Users from './pages/Users'
import NotFound from './pages/NotFound'

export default function App() {
  return (
    <>
      <Toaster position="top-right" />
      <RouteEffects />
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/login" element={<Login />} />
        <Route path="/signup" element={<Signup />} />

        <Route element={<ProtectedRoute />}>
          <Route path="/connect" element={<ConnectAccounts />} />
          <Route
            path="/assistant"
            element={
              <RoleGate roles={['creator', 'manager']}>
                <Chatbot />
              </RoleGate>
            }
          />

          <Route element={<DashboardLayout />}>
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/posts" element={<Posts />} />
            <Route path="/calendar" element={<Calendar />} />
            <Route
              path="/posts/new"
              element={
                <RoleGate roles={['creator']}>
                  <CreatePost />
                </RoleGate>
              }
            />
            <Route
              path="/posts/:id/edit"
              element={
                <RoleGate roles={['creator']}>
                  <CreatePost />
                </RoleGate>
              }
            />
            <Route
              path="/approvals"
              element={
                <RoleGate roles={['manager', 'admin']}>
                  <Approvals />
                </RoleGate>
              }
            />
            <Route
              path="/users"
              element={
                <RoleGate roles={['admin']}>
                  <Users />
                </RoleGate>
              }
            />
          </Route>
        </Route>

        <Route path="*" element={<NotFound />} />
      </Routes>
    </>
  )
}