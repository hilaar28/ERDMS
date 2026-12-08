import React, { useEffect, useState } from 'react';
import { getAuthHeaders } from '../utils/auth';

type Choice = { label: string; action: 'continue' | 'reject' };
type Step = { name: string; assignedUserId: string; choices: Choice[] };
type Workflow = { id: number; name: string; description?: string; creator_name?: string; steps: Array<Step & { id: number; step_order: number; assigned_user_name?: string }> };
type Instance = {
  id: number; workflow_name: string; document_name: string; status: string;
  current_step_name?: string; current_assignee_id?: number; current_choices?: Choice[];
  decisions: Array<{ step_name: string; choice_label: string; comments?: string; decider_name?: string }>;
};
type User = { id: number; username: string; full_name?: string };
type Document = { id: number; name: string };

const card: React.CSSProperties = { background: '#fff', border: '1px solid #e2e8f0', borderRadius: 8, padding: '1rem', marginBottom: '1rem' };
const field: React.CSSProperties = { width: '100%', boxSizing: 'border-box', padding: '0.55rem', border: '1px solid #cbd5e1', borderRadius: 5 };

const ApprovalWorkflows: React.FC<{ API_URL: string }> = ({ API_URL }) => {
  const baseUrl = API_URL.replace('/documents', '/approval-workflows');
  const [workflows, setWorkflows] = useState<Workflow[]>([]);
  const [instances, setInstances] = useState<Instance[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [documents, setDocuments] = useState<Document[]>([]);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [steps, setSteps] = useState<Step[]>([
    { name: 'Recommendation', assignedUserId: '', choices: [{ label: 'Recommended', action: 'continue' }, { label: 'Not Recommended', action: 'reject' }] },
    { name: 'Approval', assignedUserId: '', choices: [{ label: 'Approved', action: 'continue' }, { label: 'Not Approved', action: 'reject' }] }
  ]);
  const [selectedWorkflow, setSelectedWorkflow] = useState('');
  const [selectedDocument, setSelectedDocument] = useState('');
  const [comments, setComments] = useState<Record<number, string>>({});
  const [currentUserId, setCurrentUserId] = useState<number | null>(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const refresh = async () => {
    try {
      const [wfResponse, instanceResponse, userResponse, docResponse, meResponse] = await Promise.all([
        fetch(baseUrl, { headers: getAuthHeaders() }),
        fetch(`${baseUrl}/instances`, { headers: getAuthHeaders() }),
        fetch(`${baseUrl}/reviewers`, { headers: getAuthHeaders() }),
        fetch(`${API_URL}/documents`, { headers: getAuthHeaders() }),
        fetch(`${API_URL.replace('/documents', '/auth')}/me`, { headers: getAuthHeaders() })
      ]);
      if (wfResponse.ok) setWorkflows((await wfResponse.json()).data || []);
      if (instanceResponse.ok) setInstances((await instanceResponse.json()).data || []);
      if (userResponse.ok) setUsers((await userResponse.json()).data || []);
      if (docResponse.ok) setDocuments((await docResponse.json()).data || []);
      if (meResponse.ok) setCurrentUserId((await meResponse.json()).user?.id ?? null);
    } catch { setMessage('Could not load workflow data. Check your connection and permissions.'); }
  };

  useEffect(() => { refresh(); }, []);

  const updateStep = (index: number, patch: Partial<Step>) => setSteps(current => current.map((step, i) => i === index ? { ...step, ...patch } : step));
  const updateChoice = (stepIndex: number, choiceIndex: number, patch: Partial<Choice>) => setSteps(current => current.map((step, i) => i === stepIndex ? { ...step, choices: step.choices.map((choice, j) => j === choiceIndex ? { ...choice, ...patch } : choice) } : step));

  const createWorkflow = async (event: React.FormEvent) => {
    event.preventDefault(); setBusy(true); setMessage('');
    try {
      const response = await fetch(baseUrl, { method: 'POST', headers: { 'Content-Type': 'application/json', ...getAuthHeaders() }, body: JSON.stringify({ name, description, steps: steps.map(step => ({ ...step, assignedUserId: Number(step.assignedUserId) })) }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not create workflow');
      setMessage('Workflow created. You can now start it for a document.'); setName(''); setDescription(''); await refresh();
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Could not create workflow'); }
    finally { setBusy(false); }
  };

  const startWorkflow = async (event: React.FormEvent) => {
    event.preventDefault(); setBusy(true); setMessage('');
    try {
      const response = await fetch(`${baseUrl}/${selectedWorkflow}/start`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...getAuthHeaders() }, body: JSON.stringify({ documentId: Number(selectedDocument) }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not start workflow');
      setMessage('Approval workflow started.'); await refresh();
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Could not start workflow'); }
    finally { setBusy(false); }
  };

  const decide = async (instance: Instance, choice: Choice) => {
    setBusy(true); setMessage('');
    try {
      const response = await fetch(`${baseUrl}/instances/${instance.id}/decision`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...getAuthHeaders() }, body: JSON.stringify({ choiceLabel: choice.label, comments: comments[instance.id] || '' }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not record decision');
      setMessage('Decision recorded.'); setComments(current => ({ ...current, [instance.id]: '' })); await refresh();
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Could not record decision'); }
    finally { setBusy(false); }
  };

  return <div style={{ color: '#1e293b' }}>
    <h2 style={{ marginTop: 0 }}>Approval Workflows</h2>
    <p style={{ color: '#64748b' }}>Create reusable approval paths with named stages, assigned reviewers, and custom decision terms. A “continue” choice advances the workflow; a “reject” choice ends it.</p>
    {message && <div role="status" style={{ ...card, borderColor: '#93c5fd', color: '#1d4ed8' }}>{message}</div>}

    <section style={card}>
      <h3 style={{ marginTop: 0 }}>Design a workflow</h3>
      <form onSubmit={createWorkflow}>
        <label>Workflow name<input required value={name} onChange={e => setName(e.target.value)} style={{ ...field, margin: '0.35rem 0 0.8rem' }} placeholder="e.g. Records approval" /></label>
        <label>Description<textarea value={description} onChange={e => setDescription(e.target.value)} style={{ ...field, margin: '0.35rem 0 0.8rem' }} rows={2} /></label>
        {steps.map((step, index) => <div key={index} style={{ border: '1px solid #e2e8f0', borderRadius: 6, padding: '0.85rem', margin: '0.8rem 0' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center' }}><strong>Stage {index + 1}</strong>{steps.length > 1 && <button type="button" onClick={() => setSteps(value => value.filter((_, i) => i !== index))}>Remove stage</button>}</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(200px,1fr))', gap: 10, marginTop: 10 }}>
            <label>Stage name<input required value={step.name} onChange={e => updateStep(index, { name: e.target.value })} style={field} /></label>
            <label>Reviewer<select required value={step.assignedUserId} onChange={e => updateStep(index, { assignedUserId: e.target.value })} style={field}><option value="">Select reviewer</option>{users.map(user => <option key={user.id} value={user.id}>{user.full_name || user.username}</option>)}</select></label>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(200px,1fr))', gap: 10, marginTop: 10 }}>
            {step.choices.map((choice, choiceIndex) => <div key={choiceIndex} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <label>Decision term<input required value={choice.label} onChange={e => updateChoice(index, choiceIndex, { label: e.target.value })} style={field} /></label>
              <label>Outcome<select value={choice.action} onChange={e => updateChoice(index, choiceIndex, { action: e.target.value as Choice['action'] })} style={field}><option value="continue">Continue</option><option value="reject">Reject</option></select></label>
            </div>)}
          </div>
        </div>)}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" onClick={() => setSteps(value => [...value, { name: '', assignedUserId: '', choices: [{ label: 'Recommended', action: 'continue' }, { label: 'Not Recommended', action: 'reject' }] }])} style={{ padding: '0.55rem 0.8rem' }}>+ Add stage</button>
          <button type="submit" disabled={busy} style={{ padding: '0.55rem 0.9rem', border: 0, borderRadius: 5, color: '#fff', background: '#4c1d95' }}>{busy ? 'Saving…' : 'Save workflow'}</button>
        </div>
      </form>
    </section>

    <section style={card}>
      <h3 style={{ marginTop: 0 }}>Start approval for a document</h3>
      <form onSubmit={startWorkflow} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(200px,1fr))', gap: 10, alignItems: 'end' }}>
        <label>Workflow<select required value={selectedWorkflow} onChange={e => setSelectedWorkflow(e.target.value)} style={field}><option value="">Select workflow</option>{workflows.map(workflow => <option key={workflow.id} value={workflow.id}>{workflow.name}</option>)}</select></label>
        <label>Document<select required value={selectedDocument} onChange={e => setSelectedDocument(e.target.value)} style={field}><option value="">Select document</option>{documents.map(doc => <option key={doc.id} value={doc.id}>{doc.name}</option>)}</select></label>
        <button disabled={busy || !workflows.length || !documents.length} style={{ padding: '0.6rem', border: 0, borderRadius: 5, color: '#fff', background: '#2563eb' }}>Start workflow</button>
      </form>
    </section>

    <section style={card}>
      <h3 style={{ marginTop: 0 }}>Approval status and history</h3>
      {instances.length === 0 && <p style={{ color: '#64748b' }}>No approval workflows to show.</p>}
      {instances.map(instance => <article key={instance.id} style={{ borderTop: '1px solid #e2e8f0', padding: '0.85rem 0' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}><strong>{instance.workflow_name} · {instance.document_name}</strong><span style={{ textTransform: 'capitalize', color: instance.status === 'approved' ? '#15803d' : instance.status === 'rejected' ? '#b91c1c' : '#a16207' }}>{instance.status}</span></div>
        {instance.status === 'pending' && <p>Current stage: {instance.current_step_name || 'Pending'}{instance.current_assignee_name ? ` · ${instance.current_assignee_name}` : ''}</p>}
        {(instance.decisions || []).map((decision, i) => <div key={i} style={{ color: '#475569', fontSize: '0.9rem' }}>{decision.step_name}: <strong>{decision.choice_label}</strong>{decision.decider_name ? ` · ${decision.decider_name}` : ''}{decision.comments ? ` · ${decision.comments}` : ''}</div>)}
        {instance.status === 'pending' && instance.current_assignee_id === currentUserId && <div style={{ marginTop: 8 }}>
          <textarea aria-label="Decision comments" placeholder="Optional comments" rows={2} value={comments[instance.id] || ''} onChange={e => setComments(value => ({ ...value, [instance.id]: e.target.value }))} style={{ ...field, marginBottom: 8 }} />
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>{(instance.current_choices || []).map(choice => <button key={choice.label} type="button" disabled={busy} onClick={() => decide(instance, choice)} style={{ padding: '0.5rem 0.8rem', border: 0, borderRadius: 5, color: '#fff', background: choice.action === 'reject' ? '#b91c1c' : '#15803d' }}>{choice.label}</button>)}</div>
        </div>}
      </article>)}
    </section>
  </div>;
};

export default ApprovalWorkflows;
