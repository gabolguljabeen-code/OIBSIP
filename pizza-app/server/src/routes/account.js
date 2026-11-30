import { Router } from 'express';
import { Order } from '../models/index.js';
import { protect } from '../middleware/auth.js';

const router = Router();
const asyncRoute = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
router.use(protect);

router.get('/profile', (req, res) => res.json({ name: req.user.name, email: req.user.email, phone: req.user.phone || '', addresses: req.user.addresses || [] }));
router.patch('/profile', asyncRoute(async (req, res) => {
  const name = String(req.body.name || '').trim();
  const phone = String(req.body.phone || '').trim();
  if (name.length < 2 || name.length > 100 || phone.length > 30) return res.status(400).json({ message: 'Enter a valid name and phone number' });
  req.user.name = name;
  req.user.phone = phone;
  await req.user.save();
  res.json({ name: req.user.name, email: req.user.email, phone: req.user.phone, addresses: req.user.addresses || [] });
}));
router.put('/addresses', asyncRoute(async (req, res) => {
  const input = req.body.address;
  if (!input || !String(input.recipient || '').trim() || !String(input.phone || '').trim() || !String(input.line1 || '').trim() || !String(input.city || '').trim()) return res.status(400).json({ message: 'Add a recipient, phone, street address and city' });
  const address = { label: String(input.label || 'Home').trim().slice(0, 40), recipient: String(input.recipient).trim().slice(0, 100), phone: String(input.phone).trim().slice(0, 30), line1: String(input.line1).trim().slice(0, 200), line2: String(input.line2 || '').trim().slice(0, 200), city: String(input.city).trim().slice(0, 80), instructions: String(input.instructions || '').trim().slice(0, 500), isDefault: req.user.addresses.length === 0 };
  if (!req.user.addresses) req.user.addresses = [];
  req.user.addresses.push(address);
  await req.user.save();
  res.status(201).json(req.user.addresses);
}));
router.delete('/addresses/:index', asyncRoute(async (req, res) => {
  const index = Number(req.params.index);
  if (!Number.isInteger(index) || index < 0 || index >= req.user.addresses.length) return res.status(404).json({ message: 'Address not found' });
  req.user.addresses.splice(index, 1);
  await req.user.save();
  res.json(req.user.addresses);
}));
router.post('/orders/:id/cancel', asyncRoute(async (req, res) => {
  const order = await Order.findOne({ _id: req.params.id, user: req.user.id });
  if (!order) return res.status(404).json({ message: 'Order not found' });
  if (order.status !== 'Awaiting Confirmation' || order.payment?.method !== 'cash_on_delivery') return res.status(409).json({ message: 'Orders can only be cancelled before the kitchen confirms them' });
  order.status = 'Cancelled';
  await order.save();
  req.app.get('io').to(`user:${order.user}`).emit('order:statusUpdated', { orderId: order.id, status: order.status });
  req.app.get('io').to('admins').emit('order:new', { orderId: order.id, status: order.status });
  res.json(order);
}));

export default router;
