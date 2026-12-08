import express from 'express';
import { requireAuth, requirePermission } from '../middleware/auth.js';
import {
  createApprovalWorkflow,
  getApprovalWorkflows,
  getApprovalReviewers,
  startApprovalWorkflow,
  getApprovalInstances,
  decideApprovalInstance
} from '../models/approvalWorkflows.js';

const router = express.Router();
router.use(requireAuth);

router.get('/', requirePermission('document:search'), async (req, res) => {
  try {
    res.json({ data: await getApprovalWorkflows() });
  } catch (error) {
    console.error('Failed to load approval workflows:', error);
    res.status(500).json({ error: 'Failed to load approval workflows' });
  }
});

router.get('/reviewers', async (req, res) => {
  try {
    res.json({ data: await getApprovalReviewers() });
  } catch (error) {
    console.error('Failed to load workflow reviewers:', error);
    res.status(500).json({ error: 'Failed to load workflow reviewers' });
  }
});

router.post('/', requirePermission('document:create'), async (req, res) => {
  try {
    const { name, description, steps } = req.body;
    if (!name?.trim()) return res.status(400).json({ error: 'Workflow name is required' });
    if (!Array.isArray(steps) || steps.length < 1) return res.status(400).json({ error: 'Add at least one approval step' });
    for (const [index, step] of steps.entries()) {
      if (!step.name?.trim() || !Number.isInteger(Number(step.assignedUserId))) {
        return res.status(400).json({ error: `Step ${index + 1} needs a name and assigned reviewer` });
      }
      if (!Array.isArray(step.choices) || step.choices.length < 2 || step.choices.some(choice => !choice.label?.trim() || !['continue', 'reject'].includes(choice.action))) {
        return res.status(400).json({ error: `Step ${index + 1} needs at least two named decision options with an outcome` });
      }
      const labels = step.choices.map(choice => choice.label.trim().toLowerCase());
      if (new Set(labels).size !== labels.length || !step.choices.some(choice => choice.action === 'continue') || !step.choices.some(choice => choice.action === 'reject')) {
        return res.status(400).json({ error: `Step ${index + 1} needs unique labels and both continue and reject outcomes` });
      }
    }
    const workflow = await createApprovalWorkflow({
      name: name.trim(), description, createdBy: req.user.id,
      steps: steps.map(step => ({
        name: step.name.trim(), assignedUserId: Number(step.assignedUserId),
        choices: step.choices.map(choice => ({ label: choice.label.trim(), action: choice.action }))
      }))
    });
    res.status(201).json({ message: 'Approval workflow created', data: workflow });
  } catch (error) {
    console.error('Failed to create approval workflow:', error);
    res.status(500).json({ error: 'Failed to create approval workflow' });
  }
});

router.get('/instances', async (req, res) => {
  try {
    res.json({ data: await getApprovalInstances(req.user.id) });
  } catch (error) {
    console.error('Failed to load approval requests:', error);
    res.status(500).json({ error: 'Failed to load approval requests' });
  }
});

router.post('/:id/start', requirePermission('document:update'), async (req, res) => {
  try {
    const { documentId } = req.body;
    if (!Number.isInteger(Number(documentId))) return res.status(400).json({ error: 'Select a document' });
    const instance = await startApprovalWorkflow({ workflowId: Number(req.params.id), documentId: Number(documentId), createdBy: req.user.id });
    res.status(201).json({ message: 'Approval workflow started', data: instance });
  } catch (error) {
    const notFound = ['Workflow not found', 'Document not found', 'Workflow has no steps'].includes(error.message);
    res.status(notFound ? 404 : 500).json({ error: error.message || 'Failed to start approval workflow' });
  }
});

router.post('/instances/:id/decision', async (req, res) => {
  try {
    const { choiceLabel, comments } = req.body;
    if (!choiceLabel?.trim()) return res.status(400).json({ error: 'Choose a decision' });
    const instance = await decideApprovalInstance({ instanceId: Number(req.params.id), userId: req.user.id, choiceLabel: choiceLabel.trim(), comments });
    res.json({ message: 'Decision recorded', data: instance });
  } catch (error) {
    const forbidden = error.message === 'Only the assigned reviewer can decide this step';
    const badRequest = ['This approval is no longer pending', 'Decision option is invalid'].includes(error.message);
    res.status(forbidden ? 403 : badRequest ? 400 : 500).json({ error: error.message || 'Failed to record decision' });
  }
});

export default router;
