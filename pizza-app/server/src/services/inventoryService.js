import { Inventory, Order } from '../models/index.js';
import { checkLowStock } from '../jobs/stockAlertJob.js';

function requiredIngredients(order) {
  const quantities = new Map();
  for (const pizza of order.items || []) {
    const ids = [
      pizza.base,
      ...(pizza.sauces?.length ? pizza.sauces : pizza.sauce ? [pizza.sauce] : []),
      ...(pizza.cheeses?.length ? pizza.cheeses : pizza.cheese ? [pizza.cheese] : []),
      ...(pizza.vegetables || [])
    ].filter(Boolean);
    for (const id of ids) quantities.set(String(id), (quantities.get(String(id)) || 0) + pizza.quantity);
  }
  return quantities;
}

// Claim the order atomically so concurrent confirmation requests cannot deduct
// the same ingredients twice. Any partial deduction is rolled back on failure.
export async function deductStock(order) {
  const claim = await Order.updateOne(
    { _id: order._id, stockDeducted: { $ne: true }, stockDeducting: { $ne: true } },
    { $set: { stockDeducting: true } }
  );
  if (!claim.modifiedCount) {
    const current = await Order.findById(order._id).select('stockDeducted');
    if (current?.stockDeducted) return;
    throw new Error('Stock is already being checked for this order. Please retry in a moment.');
  }

  const applied = [];
  try {
    for (const [id, quantity] of requiredIngredients(order)) {
      const updated = await Inventory.findOneAndUpdate(
        { _id: id, isActive: true, quantity: { $gte: quantity } },
        { $inc: { quantity: -quantity } },
        { new: true }
      );
      if (!updated) throw new Error('One or more ingredients ran out before the order could be confirmed. No stock was deducted.');
      applied.push([id, quantity]);
    }
    await Order.updateOne({ _id: order._id }, { $set: { stockDeducted: true, stockDeducting: false } });
    order.stockDeducted = true;
    checkLowStock().catch(error => console.error('Fast stock alert failed:', error.message));
  } catch (error) {
    for (const [id, quantity] of applied.reverse()) {
      await Inventory.updateOne({ _id: id }, { $inc: { quantity } });
    }
    await Order.updateOne({ _id: order._id }, { $set: { stockDeducted: false, stockDeducting: false } });
    order.stockDeducted = false;
    throw error;
  }
}
