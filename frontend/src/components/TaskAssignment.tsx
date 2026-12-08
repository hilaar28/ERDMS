import React, { useState, useEffect } from 'react';
import { getAuthHeaders, getRefreshToken, getToken, clearTokens } from '../utils/auth';
import DocumentViewer from './DocumentViewer';
import '../overdue.css';

interface Task {
  id: number;
  title: string;
  description: string;
  document_id: number;
  document_name: string;
  assigned_to: number;
  assignee_username: string;
  assignee_full_name: string;
  assigned_by: number;
  assigner_username: string;
  assigner_full_name: string;
  folio_number?: string;
  requirement_type?: string;
  recommender_username?: string;
  recommender_full_name?: string;
  approver_username?: string;
  approver_full_name?: string;
  status: string;
  priority: string;
  due_date: string;
  completed_at: string;
  created_at: string;
  updated_at: string;
}

interface User {
  id: number;
  username: string;
  full_name: string;
}

interface TaskAssignmentProps {
  API_URL: string;
}

const TaskAssignment: React.FC<TaskAssignmentProps> = ({ API_URL }) => {
  const tasksUrl = API_URL.replace('/documents', '/tasks');
  const authUrl = API_URL.replace('/documents', '/auth');

  const [tasks, setTasks] = useState<Task[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [documents, setDocuments] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ type: string; text: string }>({ type: '', text: '' });
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [showAssignForm, setShowAssignForm] = useState(false);
  const [viewMode, setViewMode] = useState<'all' | 'my'>('all');
  const [viewingDocumentId, setViewingDocumentId] = useState<number | null>(null);

  const [taskForm, setTaskForm] = useState({
    title: '',
    description: '',
    documentId: '',
    assignedTo: '',
    priority: 'normal',
    dueDate: '',
    requirementType: '',
    recommenderId: '',
    approverId: ''
  });

  const [assignForm, setAssignForm] = useState({
    taskId: '',
    userId: '',
    roleInTask: ''
  });

  const [currentUserId, setCurrentUserId] = useState<number | null>(null);

  const getCurrentUser = async () => {
    const token = getToken();
    if (!token) return;
    try {
      const response = await fetch(`${authUrl}/me`, { headers: { 'Authorization': `Bearer ${token}` } });
      if (response.ok) {
        const data = await response.json();
        setCurrentUserId(data.user.id);
      }
    } catch (error) {
      console.error('Failed to get current user:', error);
    }
  };

  const fetchTasks = async () => {
    try {
      const response = await fetch(`${tasksUrl}/tasks`, { headers: getAuthHeaders() });
      if (response.ok) {
        const data = await response.json();
        setTasks(data.data || []);
      }
    } catch (error) {
      console.error('Failed to fetch tasks:', error);
    }
  };

  const fetchUsers = async () => {
    try {
      const response = await fetch(`${authUrl}/users`, { headers: getAuthHeaders() });
      if (response.ok) {
        const data = await response.json();
        setUsers(data.data || []);
      }
    } catch (error) {
      console.error('Failed to fetch users:', error);
    }
  };

  const fetchDocuments = async () => {
    try {
      const response = await fetch(`${API_URL}/documents`, { headers: getAuthHeaders() });
      if (response.ok) {
        const data = await response.json();
        setDocuments(data.data || []);
      }
    } catch (error) {
      console.error('Failed to fetch documents:', error);
    }
  };

  const fetchMyTasks = async () => {
    try {
      const response = await fetch(`${tasksUrl}/me/tasks`, { headers: getAuthHeaders() });
      if (response.ok) {
        const data = await response.json();
        setTasks(data.data || []);
      }
    } catch (error) {
      console.error('Failed to fetch my tasks:', error);
    }
  };

  useEffect(() => {
    fetchTasks();
    fetchUsers();
    fetchDocuments();
    getCurrentUser();
  }, []);

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskForm.title.trim()) {
      setMessage({ type: 'error', text: 'Task title is required' });
      return;
    }

    if (!taskForm.requirementType) {
      setMessage({ type: 'error', text: 'Please specify the requirement type (approval, recommendation, for recommendation and approval, or for information)' });
      return;
    }

    if (taskForm.requirementType === 'recommendation_approval' && !taskForm.recommenderId) {
      setMessage({ type: 'error', text: 'Recommender must be assigned for recommendation and approval tasks' });
      return;
    }

    if (taskForm.requirementType === 'recommendation_approval' && !taskForm.approverId) {
      setMessage({ type: 'error', text: 'Approver must be assigned for recommendation and approval tasks' });
      return;
    }

    setLoading(true);
    setMessage({ type: '', text: '' });

    try {
      const selectedDoc = documents.find(
        (d) => String(d.id) === String(taskForm.documentId)
      );
      const folioNumberId = selectedDoc?.folio_number_id
        ? parseInt(selectedDoc.folio_number_id)
        : null;

      const response = await fetch(`${tasksUrl}/tasks`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders()
        },
         body: JSON.stringify({
           title: taskForm.title,
           description: taskForm.description,
           documentId: taskForm.documentId ? parseInt(taskForm.documentId) : null,
           folioNumberId,
           requirementType: taskForm.requirementType || null,
           assignedTo: taskForm.assignedTo ? parseInt(taskForm.assignedTo) : null,
           priority: taskForm.priority,
           dueDate: taskForm.dueDate || null,
           recommenderId: taskForm.requirementType === 'recommendation_approval' && taskForm.recommenderId ? parseInt(taskForm.recommenderId) : null,
           approverId: taskForm.requirementType === 'recommendation_approval' && taskForm.approverId ? parseInt(taskForm.approverId) : null
         })
      });

      const data = await response.json();
      if (response.ok) {
        setMessage({ type: 'success', text: 'Task created successfully' });
         setTaskForm({ title: '', description: '', documentId: '', assignedTo: '', priority: 'normal', dueDate: '', requirementType: '', recommenderId: '', approverId: '' });
        setShowCreateForm(false);
        viewMode === 'my' ? fetchMyTasks() : fetchTasks();
      } else {
        setMessage({ type: 'error', text: data.error || 'Failed to create task' });
      }
    } catch (error) {
      setMessage({ type: 'error', text: 'Connection error' });
    } finally {
      setLoading(false);
    }
  };

  const handleAssignUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignForm.taskId || !assignForm.userId) {
      setMessage({ type: 'error', text: 'Task and user are required' });
      return;
    }

    setLoading(true);
    try {
      const response = await fetch(`${tasksUrl}/tasks/${assignForm.taskId}/assign`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders()
        },
        body: JSON.stringify({ userId: parseInt(assignForm.userId), roleInTask: assignForm.roleInTask })
      });

      const data = await response.json();
      if (response.ok) {
        setMessage({ type: 'success', text: 'User assigned to task' });
        setAssignForm({ taskId: '', userId: '', roleInTask: '' });
        setShowAssignForm(false);
        viewMode === 'my' ? fetchMyTasks() : fetchTasks();
      } else {
        setMessage({ type: 'error', text: data.error || 'Failed to assign user' });
      }
    } catch (error) {
      setMessage({ type: 'error', text: 'Connection error' });
    } finally {
      setLoading(false);
    }
  };

  const handleStatusChange = async (taskId: number, status: string) => {
    try {
      await fetch(`${tasksUrl}/tasks/${taskId}/status`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders()
        },
        body: JSON.stringify({ status })
      });
      if (viewMode === 'my') {
        fetchMyTasks();
      } else {
        fetchTasks();
      }
    } catch (error) {
      console.error('Error updating task status:', error);
    }
  };

  const priorityColors: Record<string, string> = {
    low: '#fd7e14',
    normal: '#6f42c1',
    high: '#ffc107',
    urgent: '#dc3545'
  };

  const statusOptions = [
    { value: 'pending', label: 'Pending', color: '#6c757d' },
    { value: 'in_progress', label: 'In Progress', color: '#6f42c1' },
    { value: 'completed', label: 'Completed', color: '#fd7e14' },
    { value: 'cancelled', label: 'Cancelled', color: '#dc3545' },
  ];

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <button
            onClick={() => { setViewMode('all'); fetchTasks(); setShowCreateForm(false); setShowAssignForm(false); }}
            style={{ padding: '0.5rem 1rem', backgroundColor: '#6f42c1', color: 'white', border: 'none', borderRadius: '4px', cursor: 'pointer' }}
          >
            All Tasks
          </button>
          <button
            onClick={() => { setViewMode('my'); fetchMyTasks(); setShowCreateForm(false); setShowAssignForm(false); }}
            style={{ padding: '0.5rem 1rem', backgroundColor: '#fd7e14', color: 'white', border: 'none', borderRadius: '4px', cursor: 'pointer' }}
          >
            My Tasks
          </button>
            </div>
            {taskForm.requirementType === 'recommendation_approval' && (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1rem' }}>
                <div>
                  <label style={{ display: 'block', marginBottom: '0.25rem' }}>Recommender</label>
                  <select
                    value={taskForm.recommenderId}
                    onChange={(e) => setTaskForm({...taskForm, recommenderId: e.target.value})}
                    style={{ width: '100%', padding: '0.5rem', border: '1px solid #ddd', borderRadius: '4px' }}
                  >
                    <option value="">-- Select Recommender --</option>
                    {users.map(user => (
                      <option key={user.id} value={user.id}>{user.full_name || user.username}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label style={{ display: 'block', marginBottom: '0.25rem' }}>Approver</label>
                  <select
                    value={taskForm.approverId}
                    onChange={(e) => setTaskForm({...taskForm, approverId: e.target.value})}
                    style={{ width: '100%', padding: '0.5rem', border: '1px solid #ddd', borderRadius: '4px' }}
                  >
                    <option value="">-- Select Approver --</option>
                    {users.map(user => (
                      <option key={user.id} value={user.id}>{user.full_name || user.username}</option>
                    ))}
                  </select>
                </div>
              </div>
            )}
            <div style={{ display: 'flex', gap: '0.5rem' }}>
          <button
            onClick={() => { setShowCreateForm(true); setShowAssignForm(false); }}
            style={{ padding: '0.5rem 1rem', backgroundColor: '#fd7e14', color: 'white', border: 'none', borderRadius: '4px', cursor: 'pointer' }}
          >
            + New Task
          </button>
          <button
            onClick={() => { setShowAssignForm(true); setShowCreateForm(false); }}
            style={{ padding: '0.5rem 1rem', backgroundColor: '#17a2b8', color: 'white', border: 'none', borderRadius: '4px', cursor: 'pointer' }}
          >
            + Assign User
          </button>
        </div>
      </div>

      {message.text && (
        <div style={{
          padding: '0.75rem', borderRadius: '4px', marginBottom: '1.5rem',
          backgroundColor: message.type === 'error' ? '#f8d7da' : '#d4edda',
          color: message.type === 'error' ? '#721c24' : '#155724'
        }}>
          {message.text}
        </div>
      )}

      {showCreateForm && (
        <div style={{
          padding: '1.5rem', backgroundColor: '#ffffff', borderRadius: '8px', marginBottom: '1.5rem'
        }}>
          <h3 style={{ color: '#333', marginTop: '0' }}>Create New Task</h3>
          <form onSubmit={handleCreateTask}>
            <div style={{ marginBottom: '1rem' }}>
              <label style={{ display: 'block', marginBottom: '0.25rem' }}>Title*</label>
              <input
                type="text"
                value={taskForm.title}
                onChange={(e) => setTaskForm({...taskForm, title: e.target.value})}
                required
                style={{ width: '100%', padding: '0.5rem', border: '1px solid #ddd', borderRadius: '4px' }}
              />
            </div>
            <div style={{ marginBottom: '1rem' }}>
              <label style={{ display: 'block', marginBottom: '0.25rem' }}>Description</label>
              <textarea
                value={taskForm.description}
                onChange={(e) => setTaskForm({...taskForm, description: e.target.value})}
                placeholder="Task description..."
                rows={3}
                style={{ width: '100%', padding: '0.5rem', border: '1px solid #ddd', borderRadius: '4px' }}
              />
            </div>
            <div style={{ marginBottom: '1rem' }}>
              <label style={{ display: 'block', marginBottom: '0.25rem' }}>Requirement*</label>
              <select
                value={taskForm.requirementType}
                onChange={(e) => setTaskForm({...taskForm, requirementType: e.target.value})}
                required
                style={{ width: '100%', padding: '0.5rem', border: '1px solid #ddd', borderRadius: '4px' }}
              >
                <option value="">-- Select Requirement --</option>
                <option value="approval">Approval</option>
                <option value="recommendation">Recommendation</option>
                <option value="recommendation_approval">Recommendation and Approval</option>
                <option value="information">For Information</option>
              </select>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1rem' }}>
              <div>
                <label style={{ display: 'block', marginBottom: '0.25rem' }}>Document</label>
                <select
                  value={taskForm.documentId}
                  onChange={(e) => setTaskForm({...taskForm, documentId: e.target.value})}
                  style={{ width: '100%', padding: '0.5rem', border: '1px solid #ddd', borderRadius: '4px' }}
                >
                  <option value="">-- Select Document --</option>
                  {documents.map(doc => (
                    <option key={doc.id} value={doc.id}>{doc.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label style={{ display: 'block', marginBottom: '0.25rem' }}>Assign To</label>
                <select
                  value={taskForm.assignedTo}
                  onChange={(e) => setTaskForm({...taskForm, assignedTo: e.target.value})}
                  style={{ width: '100%', padding: '0.5rem', border: '1px solid #ddd', borderRadius: '4px' }}
                >
                  <option value="">-- Select User --</option>
                  {users.map(user => (
                    <option key={user.id} value={user.id}>{user.full_name || user.username}</option>
                  ))}
                </select>
              </div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1rem' }}>
              <div>
                <label style={{ display: 'block', marginBottom: '0.25rem' }}>Priority</label>
                <select
                  value={taskForm.priority}
                  onChange={(e) => setTaskForm({...taskForm, priority: e.target.value})}
                  style={{ width: '100%', padding: '0.5rem', border: '1px solid #ddd', borderRadius: '4px' }}
                >
                  <option value="low">Low</option>
                  <option value="normal">Normal</option>
                  <option value="high">High</option>
                  <option value="urgent">Urgent</option>
                </select>
              </div>
              <div>
                <label style={{ display: 'block', marginBottom: '0.25rem' }}>Due Date</label>
                <input
                  type="date"
                  value={taskForm.dueDate}
                  onChange={(e) => setTaskForm({...taskForm, dueDate: e.target.value})}
                  style={{ width: '100%', padding: '0.5rem', border: '1px solid #ddd', borderRadius: '4px' }}
                />
              </div>
            </div>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <button
                type="submit"
                disabled={loading}
                style={{ padding: '0.5rem 1rem', backgroundColor: '#fd7e14', color: 'white', border: 'none', borderRadius: '4px', cursor: 'pointer' }}
              >
                {loading ? 'Creating...' : 'Create Task'}
              </button>
              <button
                type="button"
                onClick={() => setShowCreateForm(false)}
                style={{ padding: '0.5rem 1rem', backgroundColor: '#6c757d', color: 'white', border: 'none', borderRadius: '4px', cursor: 'pointer' }}
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {showAssignForm && (
        <div style={{
          padding: '1.5rem', backgroundColor: '#e9f7ff', borderRadius: '8px', marginBottom: '1.5rem'
        }}>
          <h3 style={{ color: '#333', marginTop: '0' }}>Assign User to Task</h3>
          <form onSubmit={handleAssignUser}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1rem' }}>
              <div>
                <label style={{ display: 'block', marginBottom: '0.25rem' }}>Task</label>
                <select
                  value={assignForm.taskId}
                  onChange={(e) => setAssignForm({...assignForm, taskId: e.target.value})}
                  required
                  style={{ width: '100%', padding: '0.5rem', border: '1px solid #ddd', borderRadius: '4px' }}
                >
                  <option value="">-- Select Task --</option>
                  {tasks.filter(t => t.status !== 'completed').map(task => (
                    <option key={task.id} value={task.id}>{task.title}</option>
                  ))}
                </select>
              </div>
              <div>
                <label style={{ display: 'block', marginBottom: '0.25rem' }}>User</label>
                <select
                  value={assignForm.userId}
                  onChange={(e) => setAssignForm({...assignForm, userId: e.target.value})}
                  required
                  style={{ width: '100%', padding: '0.5rem', border: '1px solid #ddd', borderRadius: '4px' }}
                >
                  <option value="">-- Select User --</option>
                  {users.map(user => (
                    <option key={user.id} value={user.id}>{user.full_name || user.username}</option>
                  ))}
                </select>
              </div>
            </div>
            <div style={{ marginBottom: '1rem' }}>
              <label style={{ display: 'block', marginBottom: '0.25rem' }}>Role in Task</label>
              <input
                type="text"
                value={assignForm.roleInTask}
                onChange={(e) => setAssignForm({...assignForm, roleInTask: e.target.value})}
                placeholder="e.g. Reviewer, Approver"
                style={{ width: '100%', padding: '0.5rem', border: '1px solid #ddd', borderRadius: '4px' }}
              />
            </div>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <button
                type="submit"
                disabled={loading}
                style={{ padding: '0.5rem 1rem', backgroundColor: '#17a2b8', color: 'white', border: 'none', borderRadius: '4px', cursor: 'pointer' }}
              >
                {loading ? 'Assigning...' : 'Assign'}
              </button>
              <button
                type="button"
                onClick={() => setShowAssignForm(false)}
                style={{ padding: '0.5rem 1rem', backgroundColor: '#6c757d', color: 'white', border: 'none', borderRadius: '4px', cursor: 'pointer' }}
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      <h3 style={{ color: '#333', marginBottom: '1rem' }}>My Tasks</h3>

      {currentUserId && (() => {
        const myTasks = tasks.filter(t => t.assigned_to === currentUserId || t.assigned_by === currentUserId);
        const pending = myTasks.filter(t => t.status === 'pending');
        const inProgress = myTasks.filter(t => t.status === 'in_progress');
        const completed = myTasks.filter(t => t.status === 'completed');

        const renderTaskCard = (task: Task) => {
          const isOverdue = task.status !== 'completed' && task.status !== 'cancelled' && !!task.due_date && new Date(task.due_date).getTime() < Date.now();
          return (
          <div key={task.id} style={{
            padding: '0.75rem',
            backgroundColor: 'white',
            borderRadius: '6px',
            border: '1px solid #eee',
            marginBottom: '0.5rem'
          }} className={isOverdue ? 'erdms-overdue-flash' : undefined}>
            <div style={{ fontWeight: 500, marginBottom: '0.25rem' }}>{task.title}</div>
            <div style={{ fontSize: '0.8rem', color: '#666', marginBottom: '0.25rem' }}>
              {task.document_name || 'No document'}
            </div>
            {task.folio_number && (
              <div style={{ fontSize: '0.75rem', color: '#888', marginBottom: '0.25rem' }}>
                Folio: {task.folio_number}
              </div>
            )}
             {task.requirement_type && (
               <div style={{ fontSize: '0.75rem', color: '#555', marginBottom: '0.25rem' }}>
                 Requirement: {task.requirement_type === 'information'
                   ? 'For Information'
                   : task.requirement_type === 'recommendation_approval'
                     ? 'Recommendation &amp; Approval'
                     : task.requirement_type.charAt(0).toUpperCase() + task.requirement_type.slice(1)}
               </div>
             )}
             {task.requirement_type === 'recommendation_approval' && (
               <div style={{ fontSize: '0.75rem', color: '#555', marginBottom: '0.25rem' }}>
                 Recommender: {task.recommender_full_name || task.recommender_username || 'Not assigned'} | Approver: {task.approver_full_name || task.approver_username || 'Not assigned'}
               </div>
             )}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{
                padding: '0.15rem 0.5rem',
                backgroundColor: `${priorityColors[task.priority] || '#6f42c1'}20`,
                color: priorityColors[task.priority] || '#6f42c1',
                borderRadius: '10px',
                fontSize: '0.75rem'
              }}>
                {task.priority}
              </span>
              {task.due_date && (
                <span className={isOverdue ? 'erdms-overdue-label' : undefined} style={{ fontSize: '0.75rem', color: isOverdue ? '#b91c1c' : '#999' }}>
                  {isOverdue ? 'OVERDUE · ' : ''}{new Date(task.due_date).toLocaleDateString()}
                </span>
              )}
            </div>
            <div style={{ marginTop: '0.5rem', display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
              <select
                value={task.status}
                onChange={(e) => handleStatusChange(task.id, e.target.value)}
                style={{
                  padding: '0.2rem 0.5rem',
                  border: '1px solid #ddd',
                  borderRadius: '4px',
                  backgroundColor: 'white',
                  fontSize: '0.8rem'
                }}
              >
                {statusOptions.map(opt => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </select>
              {task.document_id && (
                <button
                  type="button"
                  onClick={() => setViewingDocumentId(task.document_id)}
                  style={{
                    padding: '0.2rem 0.5rem',
                    backgroundColor: '#17a2b8',
                    color: 'white',
                    border: 'none',
                    borderRadius: '4px',
                    cursor: 'pointer',
                    fontSize: '0.8rem'
                  }}
                >
                  View Document
                </button>
              )}
            </div>
          </div>
          );
        };

        return (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '1rem' }}>
            <div style={{ backgroundColor: '#f8f9fa', padding: '1rem', borderRadius: '8px' }}>
              <h4 style={{ margin: '0 0 0.75rem 0', color: '#666', fontSize: '0.9rem' }}>
                Pending ({pending.length})
              </h4>
              {pending.length > 0 ? pending.map(renderTaskCard) : (
                <p style={{ color: '#999', fontSize: '0.85rem', textAlign: 'center', padding: '1rem' }}>No pending tasks</p>
              )}
            </div>
            <div style={{ backgroundColor: '#f8f9fa', padding: '1rem', borderRadius: '8px' }}>
              <h4 style={{ margin: '0 0 0.75rem 0', color: '#6f42c1', fontSize: '0.9rem' }}>
                In Progress ({inProgress.length})
              </h4>
              {inProgress.length > 0 ? inProgress.map(renderTaskCard) : (
                <p style={{ color: '#999', fontSize: '0.85rem', textAlign: 'center', padding: '1rem' }}>No tasks in progress</p>
              )}
            </div>
            <div style={{ backgroundColor: '#f8f9fa', padding: '1rem', borderRadius: '8px' }}>
              <h4 style={{ margin: '0 0 0.75rem 0', color: '#fd7e14', fontSize: '0.9rem' }}>
                Completed ({completed.length})
              </h4>
              {completed.length > 0 ? completed.map(renderTaskCard) : (
                <p style={{ color: '#999', fontSize: '0.85rem', textAlign: 'center', padding: '1rem' }}>No completed tasks</p>
              )}
            </div>
          </div>
        );
      })()}

      {(!currentUserId || tasks.length === 0) && (
        <p style={{ color: '#999', textAlign: 'center', marginTop: '2rem' }}>No tasks found</p>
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
  );
};

export default TaskAssignment;
