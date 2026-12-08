import pool from '../db.js';

export async function initializeApprovalWorkflowTables() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS approval_workflows (
      id SERIAL PRIMARY KEY,
      name VARCHAR(200) NOT NULL,
      description TEXT,
      created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      is_active BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS approval_workflow_steps (
      id SERIAL PRIMARY KEY,
      workflow_id INTEGER NOT NULL REFERENCES approval_workflows(id) ON DELETE CASCADE,
      step_order INTEGER NOT NULL,
      name VARCHAR(200) NOT NULL,
      assigned_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      choices JSONB NOT NULL,
      UNIQUE(workflow_id, step_order)
    )
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS approval_workflow_instances (
      id SERIAL PRIMARY KEY,
      workflow_id INTEGER NOT NULL REFERENCES approval_workflows(id),
      document_id INTEGER NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
      created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      current_step_order INTEGER NOT NULL DEFAULT 1,
      status VARCHAR(20) NOT NULL DEFAULT 'pending',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS approval_workflow_decisions (
      id SERIAL PRIMARY KEY,
      instance_id INTEGER NOT NULL REFERENCES approval_workflow_instances(id) ON DELETE CASCADE,
      step_id INTEGER NOT NULL REFERENCES approval_workflow_steps(id),
      decided_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      choice_label VARCHAR(200) NOT NULL,
      action VARCHAR(20) NOT NULL,
      comments TEXT,
      decided_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(instance_id, step_id)
    )
  `);
}

export async function createApprovalWorkflow({ name, description, createdBy, steps }) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await client.query(
      'INSERT INTO approval_workflows (name, description, created_by) VALUES ($1, $2, $3) RETURNING *',
      [name, description || null, createdBy]
    );
    const workflow = result.rows[0];
    for (let i = 0; i < steps.length; i++) {
      const step = steps[i];
      await client.query(
        `INSERT INTO approval_workflow_steps (workflow_id, step_order, name, assigned_user_id, choices)
         VALUES ($1, $2, $3, $4, $5::jsonb)`,
        [workflow.id, i + 1, step.name, step.assignedUserId, JSON.stringify(step.choices)]
      );
    }
    await client.query('COMMIT');
    return workflow;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function getApprovalWorkflows() {
  const result = await pool.query(`
    SELECT w.id, w.name, w.description, w.created_by, w.is_active, w.created_at,
      creator.full_name AS creator_name,
      COALESCE(jsonb_agg(jsonb_build_object(
        'id', s.id, 'step_order', s.step_order, 'name', s.name,
        'assigned_user_id', s.assigned_user_id, 'assigned_user_name', u.full_name,
        'choices', s.choices
      ) ORDER BY s.step_order) FILTER (WHERE s.id IS NOT NULL), '[]'::jsonb) AS steps
    FROM approval_workflows w
    LEFT JOIN users creator ON creator.id = w.created_by
    LEFT JOIN approval_workflow_steps s ON s.workflow_id = w.id
    LEFT JOIN users u ON u.id = s.assigned_user_id
    WHERE w.is_active = TRUE
    GROUP BY w.id, creator.full_name
    ORDER BY w.created_at DESC
  `);
  return result.rows;
}

export async function getApprovalReviewers() {
  const result = await pool.query(
    'SELECT id, username, full_name FROM users WHERE is_active = TRUE ORDER BY full_name NULLS LAST, username'
  );
  return result.rows;
}

export async function startApprovalWorkflow({ workflowId, documentId, createdBy }) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const template = await client.query(
      'SELECT id, name FROM approval_workflows WHERE id = $1 AND is_active = TRUE', [workflowId]
    );
    if (!template.rows[0]) throw new Error('Workflow not found');
    const doc = await client.query('SELECT id, name FROM documents WHERE id = $1', [documentId]);
    if (!doc.rows[0]) throw new Error('Document not found');
    const step = await client.query(
      'SELECT id, name, assigned_user_id FROM approval_workflow_steps WHERE workflow_id = $1 AND step_order = 1', [workflowId]
    );
    if (!step.rows[0]) throw new Error('Workflow has no steps');
    const instance = await client.query(
      `INSERT INTO approval_workflow_instances (workflow_id, document_id, created_by)
       VALUES ($1, $2, $3) RETURNING *`, [workflowId, documentId, createdBy]
    );
    if (step.rows[0].assigned_user_id) {
      await client.query(
        `INSERT INTO notifications (user_id, document_id, message, notification_type, metadata)
         VALUES ($1, $2, $3, 'approval_requested', $4::jsonb)`,
        [step.rows[0].assigned_user_id, documentId,
          `Approval requested: ${step.rows[0].name} for ${doc.rows[0].name}`,
          JSON.stringify({ workflow_id: workflowId, instance_id: instance.rows[0].id, step_id: step.rows[0].id })]
      );
    }
    await client.query('COMMIT');
    return instance.rows[0];
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function getApprovalInstances(userId) {
  const result = await pool.query(`
    SELECT i.*, w.name AS workflow_name, d.name AS document_name,
      s.id AS current_step_id, s.name AS current_step_name,
      s.assigned_user_id AS current_assignee_id, assignee.full_name AS current_assignee_name,
      s.choices AS current_choices,
      COALESCE((SELECT jsonb_agg(jsonb_build_object(
        'step_name', ds.name, 'choice_label', dec.choice_label, 'action', dec.action,
        'comments', dec.comments, 'decided_at', dec.decided_at, 'decider_name', decider.full_name
      ) ORDER BY ds.step_order)
      FROM approval_workflow_decisions dec
      JOIN approval_workflow_steps ds ON ds.id = dec.step_id
      LEFT JOIN users decider ON decider.id = dec.decided_by
      WHERE dec.instance_id = i.id), '[]'::jsonb) AS decisions
    FROM approval_workflow_instances i
    JOIN approval_workflows w ON w.id = i.workflow_id
    JOIN documents d ON d.id = i.document_id
    LEFT JOIN approval_workflow_steps s ON s.workflow_id = i.workflow_id AND s.step_order = i.current_step_order
    LEFT JOIN users assignee ON assignee.id = s.assigned_user_id
    WHERE i.created_by = $1 OR s.assigned_user_id = $1 OR EXISTS (
      SELECT 1 FROM approval_workflow_decisions dec WHERE dec.instance_id = i.id AND dec.decided_by = $1
    )
    ORDER BY i.updated_at DESC
  `, [userId]);
  return result.rows;
}

export async function decideApprovalInstance({ instanceId, userId, choiceLabel, comments }) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const current = await client.query(`
      SELECT i.*, s.id AS step_id, s.name AS step_name, s.assigned_user_id, s.choices,
        w.name AS workflow_name, d.name AS document_name
      FROM approval_workflow_instances i
      JOIN approval_workflow_steps s ON s.workflow_id = i.workflow_id AND s.step_order = i.current_step_order
      JOIN approval_workflows w ON w.id = i.workflow_id
      JOIN documents d ON d.id = i.document_id
      WHERE i.id = $1 FOR UPDATE OF i
    `, [instanceId]);
    const instance = current.rows[0];
    if (!instance || instance.status !== 'pending') throw new Error('This approval is no longer pending');
    if (instance.assigned_user_id !== userId) throw new Error('Only the assigned reviewer can decide this step');
    const choice = instance.choices.find(item => item.label === choiceLabel);
    if (!choice) throw new Error('Decision option is invalid');
    await client.query(
      `INSERT INTO approval_workflow_decisions (instance_id, step_id, decided_by, choice_label, action, comments)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [instanceId, instance.step_id, userId, choice.label, choice.action, comments || null]
    );

    let status = 'pending';
    let nextStepOrder = instance.current_step_order + 1;
    let nextReviewerId = null;
    let nextStepId = null;
    let nextStepName = null;
    if (choice.action === 'reject') status = 'rejected';
    else {
      const nextStep = await client.query(
        'SELECT id, name, assigned_user_id FROM approval_workflow_steps WHERE workflow_id = $1 AND step_order = $2',
        [instance.workflow_id, nextStepOrder]
      );
      if (!nextStep.rows[0]) status = 'approved';
      else {
        nextReviewerId = nextStep.rows[0].assigned_user_id;
        nextStepId = nextStep.rows[0].id;
        nextStepName = nextStep.rows[0].name;
      }
    }
    const updated = await client.query(
      `UPDATE approval_workflow_instances SET status = $1, current_step_order = $2,
       updated_at = CURRENT_TIMESTAMP WHERE id = $3 RETURNING *`,
      [status, status === 'pending' ? nextStepOrder : instance.current_step_order, instanceId]
    );

    if (status === 'pending' && nextReviewerId) {
      await client.query(
        `INSERT INTO notifications (user_id, document_id, message, notification_type, metadata)
         VALUES ($1, $2, $3, 'approval_requested', $4::jsonb)`,
        [nextReviewerId, instance.document_id,
          `Approval requested: ${nextStepName} for ${instance.document_name}`,
          JSON.stringify({ workflow_id: instance.workflow_id, instance_id: instanceId, step_id: nextStepId })]
      );
    }

    const creatorNotificationType = status === 'approved' ? 'workflow_approved' : status === 'rejected' ? 'workflow_rejected' : 'approval_decision';
    if (instance.created_by && instance.created_by !== userId) {
      const creatorMessage = status === 'pending'
        ? `${instance.step_name}: ${choice.label} for ${instance.document_name}. The next stage is ${nextStepName}.`
        : `Workflow ${status}: ${instance.document_name} — ${instance.step_name}: ${choice.label}.`;
      await client.query(
        `INSERT INTO notifications (user_id, document_id, message, notification_type, metadata)
         VALUES ($1, $2, $3, $4, $5::jsonb)`,
        [instance.created_by, instance.document_id, creatorMessage, creatorNotificationType,
          JSON.stringify({ workflow_id: instance.workflow_id, instance_id: instanceId, choice: choice.label, status })]
      );
    }
    await client.query('COMMIT');
    return updated.rows[0];
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
