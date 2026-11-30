import Razorpay from 'razorpay';

export default function getRazorpay() {
  const { RAZORPAY_KEY_ID: keyId, RAZORPAY_KEY_SECRET: keySecret } = process.env;
  if (!keyId || !keySecret || keyId.includes('xxxxx') || keySecret.includes('xxxxx')) {
    throw Object.assign(new Error('Configure Razorpay test credentials in server/.env'), { status: 503 });
  }
  if (!keyId.startsWith('rzp_test_')) {
    throw Object.assign(new Error('Only Razorpay test-mode credentials are accepted'), { status: 503 });
  }
  return new Razorpay({ key_id: keyId, key_secret: keySecret });
}
