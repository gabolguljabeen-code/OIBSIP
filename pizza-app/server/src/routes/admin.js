import { Router } from 'express';
import mongoose from 'mongoose';
import { Inventory, Order, Pizza, User } from '../models/index.js';
import { adminOnly, protect } from '../middleware/auth.js';

const router = Router();
const asyncRoute = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const pizzaFields = 'name description image cuisine price base sauce cheese vegetables isActive';

router.use(protect, adminOnly);

router.get('/overview', asyncRoute(async (_req, res) => {
  const [totalOrders, pendingOrders, completedOrders, paidRevenue, recentOrders, popular] = await Promise.all([
    Order.countDocuments({ status: { $ne: 'Cancelled' } }),
    Order.countDocuments({ status: 'Awaiting Confirmation' }),
    Order.countDocuments({ status: 'Delivered' }),
    Order.aggregate([{ $match: { 'payment.status': 'paid', status: { $ne: 'Cancelled' } } }, { $group: { _id: null, total: { $sum: '$totalAmount' } } }]),
    Order.find({ status: { $ne: 'Cancelled' } }).populate('user', 'name email').sort({ createdAt: -1 }).limit(8),
    Order.aggregate([{ $match: { status: { $ne: 'Cancelled' } } }, { $unwind: '$items' }, { $group: { _id: { $ifNull: ['$items.names.base', 'Custom pizza'] }, units: { $sum: { $ifNull: ['$items.quantity', 1] } } } }, { $sort: { units: -1 } }, { $limit: 5 }])
  ]);
  res.json({ totalOrders, pendingOrders, completedOrders, paidRevenue: paidRevenue[0]?.total || 0, recentOrders, popular });
}));

router.get('/customers', asyncRoute(async (req, res) => {
  const search = String(req.query.search || '').trim();
  const where = { role: 'user', ...(search ? { $or: [{ name: { $regex: search, $options: 'i' } }, { email: { $regex: search, $options: 'i' } }] } : {}) };
  const users = await User.find(where).select('name email phone addresses createdAt').sort({ createdAt: -1 }).limit(100).lean();
  const ids = users.map(user => user._id);
  const counts = await Order.aggregate([{ $match: { user: { $in: ids } } }, { $group: { _id: '$user', count: { $sum: 1 }, spent: { $sum: '$totalAmount' }, lastOrder: { $max: '$createdAt' } } }]);
  const byId = new Map(counts.map(row => [String(row._id), row]));
  res.json(users.map(user => ({ ...user, orders: byId.get(String(user._id))?.count || 0, orderValue: byId.get(String(user._id))?.spent || 0, lastOrder: byId.get(String(user._id))?.lastOrder || null })));
}));
router.get('/customers/:id/orders', asyncRoute(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid customer ID' });
  res.json(await Order.find({ user: req.params.id }).sort({ createdAt: -1 }));
}));
router.post('/orders/:id/cancel', asyncRoute(async (req, res) => {
  const order = await Order.findById(req.params.id);
  if (!order) return res.status(404).json({ message: 'Order not found' });
  if (order.status !== 'Awaiting Confirmation' || order.payment?.method !== 'cash_on_delivery') return res.status(409).json({ message: 'Only unconfirmed cash-on-delivery orders can be cancelled' });
  order.status = 'Cancelled';
  await order.save();
  req.app.get('io').to(`user:${order.user}`).emit('order:statusUpdated', { orderId: order.id, status: order.status });
  res.json(order);
}));

router.get('/pizzas', asyncRoute(async (_req, res) => res.json(await Pizza.find().populate('base sauce cheese vegetables').sort({ name: 1 }))));
router.post('/pizzas', asyncRoute(async (req, res) => {
  const name = String(req.body.name || '').trim();
  const price = Number(req.body.price);
  if (!name || name.length > 100 || !Number.isFinite(price) || price < 0 || !mongoose.isValidObjectId(req.body.base) || !mongoose.isValidObjectId(req.body.cheese)) return res.status(400).json({ message: 'Add a pizza name, a valid price, a crust and a cheese' });
  const ingredientIds=[req.body.base,req.body.cheese,...(req.body.sauce?[req.body.sauce]:[]),...(Array.isArray(req.body.vegetables)?req.body.vegetables:[])];
  const ingredientCount=await Inventory.countDocuments({_id:{$in:ingredientIds},isActive:true});
  if(ingredientCount!==new Set(ingredientIds.map(String)).size)return res.status(400).json({message:'Choose active crust, sauce, cheese and topping ingredients'});
  const pizza = await Pizza.create({
    name, description: String(req.body.description || '').trim(), image: String(req.body.image || '').trim(),
    cuisine: String(req.body.cuisine || 'Italian').trim(), price,
    base: req.body.base || undefined, sauce: req.body.sauce || undefined, cheese: req.body.cheese || undefined,
    vegetables: Array.isArray(req.body.vegetables) ? req.body.vegetables : [], isActive: req.body.isActive !== false
  });
  res.status(201).json(await pizza.populate('base sauce cheese vegetables'));
}));
router.patch('/pizzas/:id', asyncRoute(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid pizza ID' });
  const allowed = pizzaFields.split(' ');
  const update = Object.fromEntries(allowed.filter(key => req.body[key] !== undefined).map(key => [key, req.body[key]]));
  if (update.name !== undefined) update.name = String(update.name).trim();
  if (update.price !== undefined && (!Number.isFinite(Number(update.price)) || Number(update.price) < 0)) return res.status(400).json({ message: 'Enter a valid price' });
  if (update.base === '' || update.cheese === '') return res.status(400).json({ message: 'A menu pizza needs a crust and cheese' });
  const ingredientIds=[update.base,update.cheese,update.sauce,...(Array.isArray(update.vegetables)?update.vegetables:[])].filter(Boolean);
  if(ingredientIds.some(id=>!mongoose.isValidObjectId(id)))return res.status(400).json({message:'Choose valid pizza ingredients'});
  if(ingredientIds.length){const count=await Inventory.countDocuments({_id:{$in:ingredientIds},isActive:true});if(count!==new Set(ingredientIds.map(String)).size)return res.status(400).json({message:'Choose active pizza ingredients'});}
  const pizza = await Pizza.findByIdAndUpdate(req.params.id, update, { new: true, runValidators: true }).populate('base sauce cheese vegetables');
  if (!pizza) return res.status(404).json({ message: 'Pizza not found' });
  res.json(pizza);
}));
router.delete('/pizzas/:id', asyncRoute(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid pizza ID' });
  const pizza = await Pizza.findByIdAndUpdate(req.params.id, { isActive: false }, { new: true });
  if (!pizza) return res.status(404).json({ message: 'Pizza not found' });
  res.json({ message: 'Pizza removed from the active menu.' });
}));

export default router;
