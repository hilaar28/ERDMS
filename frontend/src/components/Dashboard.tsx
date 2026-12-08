import React, { useState, useEffect, useRef } from 'react';
import { getToken, getAuthHeaders, clearTokens, apiFetch } from '../utils/auth';
import DocumentList from './DocumentList';
import DocumentRegistration from './DocumentRegistration';
import AuthModule from './AuthModule';
import IndexingModule from './IndexingModule';
import CmsModule from './CmsModule';
import VersionHistory from './VersionHistory';
import CollaborationPanel from './CollaborationPanel';
import RetentionModule from './RetentionModule';
import AuditTrail from './AuditTrail';
import TaskAssignment from './TaskAssignment';
import ApprovalWorkflows from './ApprovalWorkflows';
import NotificationCenter from './NotificationCenter';
import DocumentViewer from './DocumentViewer';
import ClassificationManagement from './ClassificationManagement';
import FolderTree from './FolderTree';
import { HorizontalBarChart, StackedBarChart, TrendLineChart } from './DashboardInfographics';
import '../overdue.css';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000/api/documents';

const quickActionStyle: React.CSSProperties = {
  border: '1px solid #ddd6fe',
  borderRadius: '6px',
  padding: '0.55rem 0.8rem',
  backgroundColor: '#f5f3ff',
  color: '#5b21b6',
  cursor: 'pointer'
};

const textActionStyle: React.CSSProperties = {
  border: 'none',
  background: 'transparent',
  color: '#6d28d9',
  cursor: 'pointer',
  fontWeight: 600
};

const listActionStyle: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'flex-start',
  gap: '0.2rem',
  width: '100%',
  padding: '0.65rem 0',
  border: 'none',
  borderBottom: '1px solid #f1f5f9',
  background: 'transparent',
  textAlign: 'left',
  cursor: 'pointer'
};

const Dashboard: React.FC<{ onLogout?: () => void }> = ({ onLogout }) => {
  const [activeModule, setActiveModule] = useState('dashboard');
  const [documents, setDocuments] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ type: string; text: string }>({ type: '', text: '' });
  const [user, setUser] = useState<any>(null);
  const [selectedDocumentId, setSelectedDocumentId] = useState<number | null>(null);
  const [modalMode, setModalMode] = useState<'history' | 'collab' | null>(null);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notificationDropdown, setNotificationDropdown] = useState(false);
  const [recentNotifications, setRecentNotifications] = useState<any[]>([]);
  const [viewingDocumentId, setViewingDocumentId] = useState<number | null>(null);
  const [selectedFileNumberId, setSelectedFileNumberId] = useState<number | null>(null);
  const [incomingTasks, setIncomingTasks] = useState<any[]>([]);
  const [inProgressTasks, setInProgressTasks] = useState<any[]>([]);
  const [weeklyFinishedTasks, setWeeklyFinishedTasks] = useState<any[]>([]);
  const [myTasks, setMyTasks] = useState<any[]>([]);
  const [dashboardDocuments, setDashboardDocuments] = useState<any[]>([]);
  const [monthlyRecords, setMonthlyRecords] = useState<any[]>([]);
  const [classCounts, setClassCounts] = useState<any[]>([]);
  const [retentionSchedule, setRetentionSchedule] = useState<any[]>([]);
  const [auditSummary, setAuditSummary] = useState<{ daily: any[]; actions: any[] }>({ daily: [], actions: [] });
  const [roles, setRoles] = useState<string[]>([]);
  const [username, setUsername] = useState<string>('');
  const notificationRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (notificationRef.current && !notificationRef.current.contains(e.target as Node)) {
        setNotificationDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    const token = getToken();
    if (token) {
      setUser({ token });
      fetchUserInfo();
    }
    fetchUnreadCount();
    fetchRecentNotifications();
    fetchTaskSummary();
    fetchDashboardDocuments();
    fetchDocumentSummary();
    const interval = setInterval(fetchUnreadCount, 30000);
    return () => clearInterval(interval);
  }, []);

  const fetchUnreadCount = async () => {
    const token = getToken();
    if (!token) return;
    try {
      const response = await apiFetch(`${API_URL.replace('/documents', '/tasks')}/me/notifications/unread/count`, {
        headers: getAuthHeaders()
      });
      if (response.ok) {
        const data = await response.json();
        setUnreadCount(data.count || 0);
      }
    } catch (error) {
      console.error('Failed to fetch unread count:', error);
    }
  };

  const fetchRecentNotifications = async () => {
    const token = getToken();
    if (!token) return;
    try {
      const response = await apiFetch(`${API_URL.replace('/documents', '/tasks')}/me/notifications?limit=5&unread=true`, {
        headers: getAuthHeaders()
      });
      if (response.ok) {
        const data = await response.json();
        setRecentNotifications(data.data || []);
      }
    } catch (error) {
      console.error('Failed to fetch notifications:', error);
    }
  };

  const fetchTaskSummary = async () => {
    const token = getToken();
    if (!token) return;
    try {
      const response = await apiFetch(`${API_URL.replace('/documents', '/tasks')}/me/tasks`, {
        headers: getAuthHeaders()
      });
      if (response.ok) {
        const data = await response.json();
        const tasks = Array.from(new Map((data.data || []).map((task: any) => [task.id, task])).values()) as any[];
        setMyTasks(tasks);
        const now = new Date();
        const weekAgo = new Date(now);
        weekAgo.setDate(now.getDate() - 7);
        setIncomingTasks(tasks.filter((t: any) => t.status === 'pending'));
        setInProgressTasks(tasks.filter((t: any) => t.status === 'in_progress'));
        setWeeklyFinishedTasks(tasks.filter((t: any) => {
          if (t.status !== 'completed') return false;
          const comp = new Date(t.completed_at);
          return !isNaN(comp.getTime()) && comp >= weekAgo;
        }));
      }
    } catch (error) {
      console.error('Failed to fetch task summary:', error);
    }
  };

  const fetchDashboardDocuments = async () => {
    try {
      const response = await apiFetch(`${API_URL}/documents`);
      if (response.ok) {
        const data = await response.json();
        setDashboardDocuments((data.data || []).slice(0, 5));
      }
    } catch (error) {
      console.error('Failed to fetch dashboard documents:', error);
    }
  };

  const fetchDocumentSummary = async () => {
    try {
      const response = await apiFetch(`${API_URL}/summary`);
      if (response.ok) {
        const data = await response.json();
        setMonthlyRecords(data.data?.monthly || []);
        setClassCounts(data.data?.classes || []);
      }
    } catch (error) {
      console.error('Failed to fetch document summary:', error);
    }
  };

  const fetchRetentionSchedule = async () => {
    try {
      const response = await apiFetch(`${API_URL.replace('/documents', '/retention')}/schedule`);
      if (response.ok) {
        const data = await response.json();
        setRetentionSchedule(data.data || []);
      }
    } catch (error) {
      console.error('Failed to fetch retention schedule:', error);
    }
  };

  const fetchAuditSummary = async () => {
    try {
      const response = await apiFetch(`${API_URL.replace('/documents', '/audit')}/dashboard-summary`);
      if (response.ok) {
        const data = await response.json();
        setAuditSummary({ daily: data.data?.daily || [], actions: data.data?.actions || [] });
      }
    } catch (error) {
      console.error('Failed to fetch audit infographic data:', error);
    }
  };

  const fetchUserInfo = async () => {
    const token = getToken();
    if (!token) return;
    try {
      const response = await apiFetch(`${API_URL.replace('/documents', '/auth')}/me`, {
        headers: getAuthHeaders()
      });
      if (response.ok) {
        const data = await response.json();
        setUsername(data.user.username || data.user.full_name || '');
        const userRoles = (data.roles || []).map((role: any) => role.name);
        setRoles(userRoles);
        if (userRoles.includes('Records Officer')) {
          fetchRetentionSchedule();
        }
        if (userRoles.includes('Administrator') || userRoles.includes('Records Officer')) {
          fetchAuditSummary();
        }
      }
    } catch (error) {
      console.error('Failed to fetch user info:', error);
    }
  };

  const handleMarkAllRead = async () => {
    const token = getToken();
    if (!token) return;
    try {
      await fetch(`${API_URL.replace('/documents', '/tasks')}/me/notifications/read`, {
        method: 'POST',
        headers: getAuthHeaders()
      });
      setRecentNotifications([]);
      setUnreadCount(0);
    } catch (error) {
      console.error('Failed to mark all read:', error);
    }
  };

  useEffect(() => {
    if (activeModule === 'documents' || activeModule === 'versioning' || activeModule === 'document-list') {
      fetchDocuments(selectedFileNumberId);
    }
  }, [activeModule, selectedFileNumberId]);

  useEffect(() => {
    const handleFocus = () => {
      if (activeModule === 'documents' || activeModule === 'versioning') {
        fetchDocuments(selectedFileNumberId);
      }
    };
    window.addEventListener('focus', handleFocus);
    return () => window.removeEventListener('focus', handleFocus);
  }, [activeModule, selectedFileNumberId]);

  const fetchDocuments = async (fileNumberId?: number | null) => {
    try {
      let url = `${API_URL}/documents`;
      const params = new URLSearchParams();
      if (fileNumberId) {
        params.set('fileNumberId', String(fileNumberId));
      }
      if (params.toString()) {
        url += `?${params.toString()}`;
      }
      const response = await fetch(url, { headers: getAuthHeaders() });
      if (response.ok) {
        const data = await response.json();
        setDocuments(data.data || []);
      }
    } catch (error: unknown) {
      const text = error instanceof Error ? error.message : 'Failed to fetch documents';
      setMessage({ type: 'error', text });
    }
  };

  const handleLogout = () => {
    clearTokens();
    setUser(null);
    if (onLogout) onLogout();
  };

  const handleDocumentAction = (documentId: number, action: 'history' | 'collab') => {
    setSelectedDocumentId(documentId);
    setModalMode(action);
  };

  const handleSelectFolder = (fileNumberId: number | null) => {
    setSelectedFileNumberId(fileNumberId);
  };

  const closeModal = () => {
    setModalMode(null);
    setSelectedDocumentId(null);
  };

  const activeTasks = myTasks.filter(task => !['completed', 'cancelled'].includes(task.status));
  const now = Date.now();
  const weekFromNow = now + 7 * 24 * 60 * 60 * 1000;
  const overdueTasks = activeTasks.filter(task => task.due_date && new Date(task.due_date).getTime() < now);
  const dueSoonTasks = activeTasks.filter(task => {
    if (!task.due_date) return false;
    const dueAt = new Date(task.due_date).getTime();
    return dueAt >= now && dueAt <= weekFromNow;
  });
  const pendingApprovals = activeTasks.filter(task =>
    task.requirement_type === 'approval' || task.requirement_type === 'recommendation_approval'
  );
  const attentionTasks = Array.from(new Map(
    [...overdueTasks, ...pendingApprovals, ...dueSoonTasks].map(task => [task.id, task])
  ).values())
    .sort((a, b) => new Date(a.due_date || '9999-12-31').getTime() - new Date(b.due_date || '9999-12-31').getTime())
    .slice(0, 5);
  const taskStatusSegments = [
    { label: 'Pending', value: myTasks.filter(task => task.status === 'pending').length, color: '#3b82f6' },
    { label: 'In progress', value: myTasks.filter(task => task.status === 'in_progress').length, color: '#8b5cf6' },
    { label: 'Completed', value: myTasks.filter(task => task.status === 'completed').length, color: '#22c55e' },
    { label: 'Other', value: Math.max(0, myTasks.length - myTasks.filter(task => ['pending', 'in_progress', 'completed'].includes(task.status)).length), color: '#94a3b8' }
  ];
  const deadlineSegments = [
    { label: 'Overdue', color: '#dc2626' },
    { label: 'Next 7 days', color: '#f97316' },
    { label: '8–30 days', color: '#eab308' },
    { label: 'Later', color: '#22c55e' }
  ];
  const getDeadlineSegments = (items: any[], getDaysRemaining: (item: any) => number | null) => deadlineSegments.map((segment, index) => ({
    ...segment,
    value: items.filter(item => {
      const days = getDaysRemaining(item);
      if (days === null || !Number.isFinite(days)) return false;
      if (index === 0) return days < 0;
      if (index === 1) return days >= 0 && days <= 7;
      if (index === 2) return days > 7 && days <= 30;
      return days > 30;
    }).length
  }));
  const deadlineRows = [
    { label: 'Tasks', segments: getDeadlineSegments(activeTasks, task => task.due_date ? (new Date(task.due_date).getTime() - now) / (24 * 60 * 60 * 1000) : null) },
    ...(roles.includes('Records Officer') ? [{ label: 'Retention', segments: getDeadlineSegments(retentionSchedule, item => Number(item.days_remaining)) }] : [])
  ];
  const monthlyRecordMap = new Map(monthlyRecords.map(item => [item.month, Number(item.count)]));
  const recordTrend = Array.from({ length: 12 }, (_, index) => {
    const date = new Date();
    date.setDate(1);
    date.setMonth(date.getMonth() - (11 - index));
    const monthKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
    return { label: date.toLocaleDateString(undefined, { month: 'short' }), value: monthlyRecordMap.get(monthKey) || 0 };
  });
  const auditDailyMap = new Map(auditSummary.daily.map(item => [item.label, Number(item.count)]));
  const auditTrend = Array.from({ length: 14 }, (_, index) => {
    const date = new Date();
    date.setHours(0, 0, 0, 0);
    date.setDate(date.getDate() - (13 - index));
    const dayKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    return { label: date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }), value: auditDailyMap.get(dayKey) || 0 };
  });

  const renderStatCard = (
    label: string,
    value: number,
    detail: string,
    palette: { accent: string; background: string; border: string },
    onClick: () => void
  ) => (
    <button
      key={label}
      onClick={onClick}
      className={label === 'Overdue' && value > 0 ? 'erdms-overdue-flash' : undefined}
      style={{
        padding: '1rem',
        border: `1px solid ${palette.border}`,
        borderLeft: `4px solid ${palette.accent}`,
        borderRadius: '8px',
        backgroundColor: palette.background,
        textAlign: 'left',
        cursor: 'pointer',
        minHeight: '104px'
      }}
    >
      <span style={{ display: 'block', color: '#64748b', fontSize: '0.85rem' }}>{label}</span>
      <strong style={{ display: 'block', margin: '0.35rem 0', color: palette.accent, fontSize: '1.8rem' }}>{value}</strong>
      <span style={{ color: '#64748b', fontSize: '0.75rem' }}>{detail}</span>
    </button>
  );

  const dashboardPanelStyle: React.CSSProperties = {
    padding: '1rem',
    border: '1px solid #e2e8f0',
    borderRadius: '8px',
    backgroundColor: 'white'
  };

  const menuItems = [
    { id: 'dashboard', label: 'Dashboard', icon: '📊' },
    { id: 'documents', label: 'Document Registration', icon: '📄' },
    { id: 'document-list', label: 'Document List', icon: '📑' },
    { id: 'versioning', label: 'Version Control', icon: '🔖' },
    { id: 'classification', label: 'Classification', icon: '🗂️' },
    { id: 'indexing', label: 'Search & Index', icon: '🔍' },
    { id: 'cms', label: 'Legal CMS', icon: '🏛️' },
    { id: 'auth', label: 'User Management', icon: '👥' },
    { id: 'retention', label: 'Retention & Disposal', icon: '🗑️' },
    { id: 'audit', label: 'Immutable Audit Trail', icon: '🔐' },
    { id: 'notifications', label: 'Notifications', icon: '🔔' },
    { id: 'tasks', label: 'Task Management', icon: '📋' },
    { id: 'approval-workflows', label: 'Approval Workflows', icon: '✅' },
  ];

  const renderModule = () => {
    switch (activeModule) {
      case 'dashboard':
        return (
          <div style={{ display: 'grid', gap: '1rem' }}>
            <section aria-label="My work summary" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.75rem' }}>
              {renderStatCard('Incoming tasks', incomingTasks.length, 'Assigned and waiting to start', { accent: '#1d4ed8', background: '#eff6ff', border: '#bfdbfe' }, () => setActiveModule('tasks'))}
              {renderStatCard('In progress', inProgressTasks.length, 'Tasks currently underway', { accent: '#6d28d9', background: '#f5f3ff', border: '#ddd6fe' }, () => setActiveModule('tasks'))}
              {renderStatCard('Overdue', overdueTasks.length, 'Active tasks past their due date', { accent: '#b91c1c', background: '#fef2f2', border: '#fecaca' }, () => setActiveModule('tasks'))}
              {renderStatCard('Due in 7 days', dueSoonTasks.length, 'Active tasks due soon', { accent: '#c2410c', background: '#fff7ed', border: '#fed7aa' }, () => setActiveModule('tasks'))}
              {renderStatCard('Awaiting approval', pendingApprovals.length, 'Approval tasks assigned to you', { accent: '#a16207', background: '#fffbeb', border: '#fde68a' }, () => setActiveModule('tasks'))}
              {renderStatCard('Completed this week', weeklyFinishedTasks.length, 'Tasks completed in the last 7 days', { accent: '#15803d', background: '#f0fdf4', border: '#bbf7d0' }, () => setActiveModule('tasks'))}
            </section>

            <section aria-label="Workload and deadlines" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1rem' }}>
              <StackedBarChart title="My tasks by status" rows={[{ label: 'Tasks', segments: taskStatusSegments }]} />
              <StackedBarChart title="Deadline outlook" rows={deadlineRows} />
            </section>

            <section aria-label="Records overview" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1rem' }}>
              <TrendLineChart title="Records registered · last 12 months" points={recordTrend} />
              <HorizontalBarChart
                title="Records by class"
                items={classCounts.map(item => ({ label: item.label, value: Number(item.count) }))}
                emptyMessage="No classified records found."
              />
            </section>

            {(roles.includes('Administrator') || roles.includes('Records Officer')) && (
              <section aria-label="Audit overview" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1rem' }}>
                <TrendLineChart title="Audit activity · last 14 days" points={auditTrend} />
                <HorizontalBarChart
                  title="Audit actions · last 30 days"
                  items={auditSummary.actions.map(item => ({ label: item.label.replace(/_/g, ' '), value: Number(item.count) }))}
                />
              </section>
            )}

            <section aria-label="Quick actions" style={{ ...dashboardPanelStyle, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.5rem' }}>
              <strong style={{ marginRight: '0.5rem' }}>Quick actions</strong>
              <button onClick={() => setActiveModule('documents')} style={quickActionStyle}>Register a document</button>
              <button onClick={() => setActiveModule('indexing')} style={quickActionStyle}>Search records</button>
              <button onClick={() => setActiveModule('tasks')} style={quickActionStyle}>Manage tasks</button>
              <button onClick={() => setActiveModule('notifications')} style={quickActionStyle}>View notifications</button>
            </section>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1rem' }}>
              <section aria-label="Recent documents" style={dashboardPanelStyle}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                  <h3 style={{ margin: 0 }}>Recent documents</h3>
                  <button onClick={() => setActiveModule('document-list')} style={textActionStyle}>View all</button>
                </div>
                {dashboardDocuments.length > 0 ? dashboardDocuments.map(doc => (
                  <button
                    key={doc.id}
                    onClick={() => setViewingDocumentId(doc.id)}
                    style={listActionStyle}
                  >
                    <span style={{ fontWeight: 600 }}>{doc.name}</span>
                    <span style={{ color: '#64748b', fontSize: '0.78rem' }}>{doc.class || 'Unclassified'} · {new Date(doc.created_at).toLocaleDateString()}</span>
                  </button>
                )) : <p style={{ color: '#64748b', marginBottom: 0 }}>No accessible documents yet.</p>}
              </section>

              <section aria-label="My work needing attention" style={dashboardPanelStyle}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                  <h3 style={{ margin: 0 }}>My work needing attention</h3>
                  <button onClick={() => setActiveModule('tasks')} style={textActionStyle}>Open tasks</button>
                </div>
                {attentionTasks.length > 0 ? attentionTasks.map(task => {
                  const dueAt = task.due_date ? new Date(task.due_date) : null;
                  const isOverdue = !!dueAt && dueAt.getTime() < Date.now();
                  const isApproval = task.requirement_type === 'approval' || task.requirement_type === 'recommendation_approval';
                  const status = isOverdue ? 'Overdue' : isApproval ? 'Approval needed' : 'Due soon';
                  return (
                    <button key={task.id} onClick={() => setActiveModule('tasks')} className={isOverdue ? 'erdms-overdue-flash' : undefined} style={listActionStyle}>
                      <span style={{ fontWeight: 600 }}>{task.title}</span>
                      <span style={{ color: isOverdue ? '#b91c1c' : '#64748b', fontSize: '0.78rem' }}>
                        {status}{dueAt ? ` · Due ${dueAt.toLocaleDateString()}` : ''}{task.document_name ? ` · ${task.document_name}` : ''}
                      </span>
                    </button>
                  );
                }) : <p style={{ color: '#64748b', marginBottom: 0 }}>No overdue, approval, or due-soon tasks.</p>}
              </section>

              <section aria-label="Unread notifications" style={dashboardPanelStyle}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                  <h3 style={{ margin: 0 }}>Unread notifications</h3>
                  <button onClick={() => setActiveModule('notifications')} style={textActionStyle}>View all</button>
                </div>
                {recentNotifications.length > 0 ? recentNotifications.slice(0, 5).map(notification => (
                  <button
                    key={notification.id}
                    onClick={() => notification.document_id ? setViewingDocumentId(notification.document_id) : setActiveModule('notifications')}
                    style={listActionStyle}
                  >
                    <span>{notification.message}</span>
                    <span style={{ color: '#64748b', fontSize: '0.78rem' }}>{new Date(notification.created_at).toLocaleString()}</span>
                  </button>
                )) : <p style={{ color: '#64748b', marginBottom: 0 }}>You’re all caught up.</p>}
              </section>

              {roles.includes('Records Officer') && (
                <section aria-label="Retention schedule" style={dashboardPanelStyle}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                    <h3 style={{ margin: 0 }}>Retention actions</h3>
                    <button onClick={() => setActiveModule('retention')} style={textActionStyle}>Open schedule</button>
                  </div>
                  {retentionSchedule.filter(item => Number(item.days_remaining) <= 30).slice(0, 5).map(item => (
                    <div key={`${item.id}-${item.dispose_at}`} style={{ ...listActionStyle, cursor: 'default' }}>
                      <span style={{ fontWeight: 600 }}>{item.name}</span>
                      <span style={{ color: Number(item.days_remaining) < 0 ? '#b91c1c' : '#64748b', fontSize: '0.78rem' }}>
                        {Number(item.days_remaining) < 0 ? 'Overdue' : `Due in ${Math.ceil(Number(item.days_remaining))} days`} · {item.policy_name}
                      </span>
                    </div>
                  ))}
                  {retentionSchedule.filter(item => Number(item.days_remaining) <= 30).length === 0 && <p style={{ color: '#64748b', marginBottom: 0 }}>No retention actions due in the next 30 days.</p>}
                </section>
              )}

            </div>
          </div>
        );
      case 'documents':
        return (
          <DocumentRegistration API_URL={API_URL} onDocumentRegistered={fetchDocuments} />
        );
      case 'document-list':
        return (
          <div>
            <h1 style={{ color: '#333', marginBottom: '1.5rem' }}>Documents</h1>
            <FolderTree API_URL={API_URL} selectedFolderId={selectedFileNumberId} onSelectFolder={handleSelectFolder} showAllDocuments={false} />
            {selectedFileNumberId !== null ? (
              <DocumentList documents={documents} onAction={handleDocumentAction} showType={true} onOpen={(id) => setViewingDocumentId(id)} emptyMessage="No documents in this folder." />
            ) : (
              <p style={{ color: '#64748b', textAlign: 'center', padding: '1rem' }}>Select a file number folder to view its documents.</p>
            )}
          </div>
        );
      case 'versioning':
        return (
          <div>
            <h1 style={{ color: '#333', marginBottom: '1.5rem' }}>Document Versioning &amp; History</h1>
            <p style={{ color: '#666', marginBottom: '1rem' }}>
              Browse folders to inspect document versions, restore an earlier copy, and review its audit history. Approval decisions are managed in Approval Workflows.
            </p>
            <FolderTree API_URL={API_URL} selectedFolderId={selectedFileNumberId} onSelectFolder={handleSelectFolder} showAllDocuments={false} />
            {selectedFileNumberId === null ? (
              <p style={{ color: '#64748b', textAlign: 'center', padding: '1rem' }}>Select a file number folder to view its documents and version history.</p>
            ) : documents.length > 0 ? (
              <DocumentList documents={documents} onAction={handleDocumentAction} showType={true} showCollaboration={false} onOpen={(id) => setViewingDocumentId(id)} />
            ) : (
              <div style={{ padding: '1rem', color: '#64748b' }}>
                No documents found in this folder.
              </div>
            )}
          </div>
        );
      case 'classification':
        return <ClassificationManagement API_URL={API_URL} />;
      case 'indexing':
        return <IndexingModule API_URL={API_URL} />;
      case 'cms':
        return <CmsModule API_URL={API_URL} />;
      case 'auth':
        return <AuthModule API_URL={API_URL} />;
      case 'retention':
        return <RetentionModule API_URL={API_URL} />;
      case 'audit':
        return <AuditTrail API_URL={API_URL} />;
      case 'notifications':
        return <NotificationCenter API_URL={API_URL} />;
      case 'tasks':
        return <TaskAssignment API_URL={API_URL} />;
      case 'approval-workflows':
        return <ApprovalWorkflows API_URL={API_URL} />;
      default:
        return null;
    }
  };

  return (
    <div style={{ display: 'flex', minHeight: '100vh', backgroundColor: '#f8fafc' }}>
      <div style={{
        width: '250px',
        backgroundColor: '#4c1d95',
        color: 'white',
        padding: '1rem',
        position: 'fixed',
        height: '100vh',
        overflowY: 'auto'
      }}>
        <div style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.75rem',
          padding: '0.5rem',
          borderBottom: '1px solid #7e22ce',
          marginBottom: '1rem'
        }}>
          <img
            src="/logo.jpg"
            alt="Logo"
            style={{ width: '40px', height: '40px', objectFit: 'contain' }}
            onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
          />
          <h2 style={{ padding: 0, borderBottom: 'none', margin: 0 }}>ERDMS</h2>
        </div>
        <nav style={{ marginTop: '1rem' }}>
          {menuItems.map(item => (
            <button
              key={item.id}
              onClick={() => {
                if (item.id === 'versioning') setSelectedFileNumberId(null);
                setActiveModule(item.id);
              }}
              style={{
                display: 'block',
                width: '100%',
                padding: '0.75rem',
                margin: '0.25rem 0',
                backgroundColor: activeModule === item.id ? '#6f42c1' : 'transparent',
                color: 'white',
                border: 'none',
                borderRadius: '4px',
                cursor: 'pointer',
                textAlign: 'left',
                fontSize: '0.9rem'
              }}
            >
              {item.icon} {item.label}
              {item.id === 'notifications' && unreadCount > 0 && (
                <span style={{
                  backgroundColor: '#fd7e14',
                  color: 'white',
                  borderRadius: '50%',
                  padding: '0.15rem 0.5rem',
                  fontSize: '0.75rem',
                  marginLeft: '0.5rem'
                }}>
                  {unreadCount}
                </span>
              )}
            </button>
          ))}
        </nav>
        {user && (
          <div style={{ marginTop: '2rem', padding: '0.5rem', borderTop: '1px solid #7e22ce' }}>
            <button
              onClick={handleLogout}
              style={{
                width: '100%',
                padding: '0.5rem',
                backgroundColor: '#fd7e14',
                color: 'white',
                border: 'none',
                borderRadius: '4px',
                cursor: 'pointer'
              }}
            >
              Logout
            </button>
          </div>
        )}
      </div>

      <div style={{
        marginLeft: '250px',
        padding: '2rem',
        width: '100%',
        maxWidth: '1200px'
      }}>
        <div style={{
          position: 'fixed',
          top: '1rem',
          right: '1rem',
          zIndex: '1000'
        }}>
          <div ref={notificationRef} style={{ position: 'relative', display: 'inline-block' }}>
            <button
              onClick={() => { setNotificationDropdown(!notificationDropdown); fetchRecentNotifications(); }}
              style={{
                position: 'relative',
                padding: '0.5rem 0.75rem',
                backgroundColor: '#4c1d95',
                color: 'white',
                border: 'none',
                borderRadius: '50px',
                cursor: 'pointer',
                fontSize: '1.1rem'
              }}
              title="Notifications"
            >
              {username && (
                <span style={{ color: '#fff', fontWeight: 500 }}>{username}</span>
              )}
              🔔
              {unreadCount > 0 && (
                <span style={{
                  position: 'absolute',
                  top: '-5px',
                  right: '-5px',
                  backgroundColor: '#fd7e14',
                  color: 'white',
                  borderRadius: '50%',
                  padding: '0.1px 6px',
                  fontSize: '0.7rem',
                  minWidth: '18px',
                  height: '18px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}>
                  {unreadCount > 99 ? '99+' : unreadCount}
                </span>
              )}
            </button>

            {notificationDropdown && (
              <div style={{
                position: 'absolute',
                top: '100%',
                right: '0',
                width: '320px',
                maxHeight: '400px',
                backgroundColor: 'white',
                border: '1px solid #ddd',
                borderRadius: '8px',
                boxShadow: '0 2px 10px rgba(0,0,0,0.15)',
                zIndex: '1001',
                overflow: 'hidden'
              }}>
                <div style={{
                  padding: '0.5rem 1rem',
                  borderBottom: '1px solid #eee',
                  backgroundColor: '#f8fafc',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center'
                }}>
                  <h3 style={{ margin: 0, fontSize: '0.9rem', color: '#333' }}>Notifications</h3>
                  {unreadCount > 0 && (
                    <button
                      onClick={handleMarkAllRead}
                      style={{
                        padding: '0.2rem 0.5rem',
                        backgroundColor: 'transparent',
                        color: '#6f42c1',
                        border: 'none',
                        borderRadius: '4px',
                        cursor: 'pointer',
                        fontSize: '0.8rem'
                      }}
                    >
                      Mark All Read
                    </button>
                  )}
                </div>

                <div style={{ maxHeight: '350px', overflowY: 'auto' }}>
                  {recentNotifications.length > 0 ? (
                    recentNotifications.map(notif => (
                      <div
                        key={notif.id}
                        onClick={() => {
                          if (notif.document_id) {
                            setViewingDocumentId(notif.document_id);
                            setNotificationDropdown(false);
                          }
                        }}
                        style={{
                          padding: '0.75rem',
                          borderBottom: '1px solid #eee',
                          backgroundColor: notif.is_read ? 'white' : '#f3e8fd',
                          cursor: notif.document_id ? 'pointer' : 'default'
                        }}
                      >
                        <div style={{ fontSize: '0.8rem', color: '#555', marginBottom: '0.25rem' }}>
                          {notif.message}
                        </div>
                        <div style={{ fontSize: '0.7rem', color: '#999' }}>
                          {new Date(notif.created_at).toLocaleTimeString()}
                        </div>
                      </div>
                    ))
                  ) : (
                    <div style={{ padding: '1rem', textAlign: 'center', color: '#999', fontSize: '0.85rem' }}>
                      No new notifications
                    </div>
                  )}
                </div>

                {recentNotifications.length > 0 && (
                  <div style={{ padding: '0.5rem', textAlign: 'center', borderTop: '1px solid #eee' }}>
                    <button
                      onClick={() => { setNotificationDropdown(false); setActiveModule('notifications'); }}
                      style={{
                        padding: '0.3rem 0.75rem',
                        backgroundColor: 'transparent',
                        color: '#6f42c1',
                        border: 'none',
                        borderRadius: '4px',
                        cursor: 'pointer',
                        fontSize: '0.8rem'
                      }}
                    >
                      View All
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
        {message.text && (
          <div style={{
            padding: '1rem',
            borderRadius: '4px',
            marginBottom: '1rem',
            backgroundColor: message.type === 'error' ? '#f8d7da' : '#d4edda',
            color: message.type === 'error' ? '#721c24' : '#155724'
          }}>
            {message.text}
          </div>
        )}

        {activeModule !== 'documents' && (
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
            <h2 style={{ margin: 0 }}>{menuItems.find(i => i.id === activeModule)?.label || ''}</h2>
            {activeModule === 'documents' && (
              <button
                onClick={() => fetchDocuments()}
                style={{
                  padding: '0.5rem 1rem',
                  backgroundColor: '#17a2b8',
                  color: 'white',
                  border: 'none',
                  borderRadius: '4px',
                  cursor: 'pointer'
                }}
              >
                Refresh
              </button>
            )}
          </div>
        )}

        {renderModule()}

        {modalMode && selectedDocumentId && (
          <div style={{
            position: 'fixed',
            top: '0',
            left: '0',
            width: '100vw',
            height: '100vh',
            backgroundColor: 'rgba(0,0,0,0.5)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: '9999'
          }}>
            <div style={{
              backgroundColor: 'white',
              borderRadius: '8px',
              maxWidth: '80vw',
              maxHeight: '80vh',
              overflow: 'auto',
              margin: '1rem'
            }}>
              {modalMode === 'history' && (
                <VersionHistory
                  documentId={selectedDocumentId}
                  API_URL={API_URL}
                  onClose={closeModal}
                />
              )}
              {modalMode === 'collab' && (
                <CollaborationPanel
                  documentId={selectedDocumentId}
                  API_URL={API_URL}
                />
              )}
              <div style={{ padding: '1rem', textAlign: 'center' }}>
                <button
                  onClick={closeModal}
                  style={{
                    padding: '0.5rem 1rem',
                    backgroundColor: '#6c757d',
                    color: 'white',
                    border: 'none',
                    borderRadius: '4px',
                    cursor: 'pointer'
                  }}
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}

        {viewingDocumentId && (
          <div style={{
            position: 'fixed',
            top: '0',
            left: '0',
            width: '100vw',
            height: '100vh',
            backgroundColor: 'rgba(0,0,0,0.5)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: '9999'
          }}>
            <div style={{
              backgroundColor: 'white',
              borderRadius: '8px',
              width: '90vw',
              maxWidth: '900px',
              maxHeight: '85vh',
              overflow: 'auto',
              margin: '1rem'
            }}>
              <DocumentViewer
                documentId={viewingDocumentId}
                API_URL={API_URL}
                onClose={() => setViewingDocumentId(null)}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default Dashboard;
