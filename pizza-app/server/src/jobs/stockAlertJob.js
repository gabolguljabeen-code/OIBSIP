import cron from 'node-cron';
import { Inventory } from '../models/index.js';
import { sendEmail } from '../services/emailService.js';

export async function checkLowStock() {
  try {
    const low = await Inventory.find({
      isActive: true,
      lowStockAlertSent: false,
      $expr: { $lte: ['$quantity', '$threshold'] }
    });
    if (!low.length) return;

    const recipient = process.env.ADMIN_ALERT_EMAIL || process.env.ADMIN_EMAIL;
    if (!recipient) {
      console.warn('Low-stock alert skipped: set ADMIN_ALERT_EMAIL or ADMIN_EMAIL.');
      return;
    }

    const lines = low.map(item => `${item.name} (${item.category}): ${item.quantity} remaining; threshold ${item.threshold}`).join('\n');
    await sendEmail({ to: recipient, subject: 'Crust & Co. low stock alert', text: `Please restock these ingredients:\n${lines}` });
    await Inventory.updateMany({ _id: { $in: low.map(item => item._id) } }, { $set: { lowStockAlertSent: true } });
    console.log(`Low-stock alert sent for ${low.length} ingredient(s)`);
  } catch (error) {
    console.error('Low-stock check failed:', error.message);
  }
}

export function startStockAlertJob() {
  const schedule = process.env.STOCK_CHECK_CRON || '*/30 * * * *';
  cron.schedule(schedule, () => {
    console.log('Running scheduled low-stock check');
    checkLowStock();
  });
  console.log(`Stock alert job scheduled: ${schedule}`);
  checkLowStock();
}
