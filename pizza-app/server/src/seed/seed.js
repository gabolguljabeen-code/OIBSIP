import 'dotenv/config';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { Inventory, User } from '../models/index.js';

const ingredients = [
  ['base', 'Classic Hand-Stretched', 450, 'hand-stretched.jfif'],
  ['base', 'Crispy Thin Crust', 500, 'crispy-thin-crust.jpg'],
  ['base', 'Whole Wheat', 550, 'whole-wheat.jfif'],
  ['base', 'Cheese Burst', 650, 'cheese-burst.jfif'],
  ['base', 'Multigrain Crust', 600, 'whole-wheat.jfif'],
  ['sauce', 'San Marzano Tomato', 120, 'san-marzano-sauce.jfif'],
  ['sauce', 'Spicy Arrabbiata', 140, 'arrabbiata-sauce.jpg'],
  ['sauce', 'Creamy Garlic', 160, 'garlic-pizza-sauce.jpg'],
  ['sauce', 'Smoky BBQ', 160, 'smoky-bbq-sauce.jpg'],
  ['sauce', 'Basil Pesto', 170, 'basil-sauce.jpg'],
  ['cheese', 'Fresh Mozzarella', 250, 'fresh-mozzarella.jfif'],
  ['cheese', 'Aged Cheddar', 280, 'aged-cheddar.jfif'],
  ['cheese', 'Four-Cheese Blend', 350, 'four-cheese-blend.jfif'],
  ['cheese', 'Vegan Cheese', 300, 'vegan-cheese.jpg'],
  ['vegetable', 'Fresh Basil', 60, 'basil-sauce.jpg'],
  ['vegetable', 'Roasted Mushrooms', 100, 'roasted-mushrooms.jfif'],
  ['vegetable', 'Sweet Capsicum', 80, 'sweet-capsicum.jpg'],
  ['vegetable', 'Black Olives', 90, 'black-olives.jfif'],
  ['vegetable', 'Red Onion', 60, 'red-onions.jpg'],
  ['vegetable', 'Sweet Corn', 80, 'sweet-corn.webp'],
  ['vegetable', 'Jalapeños', 80, 'jalapinos.webp'],
  ['vegetable', 'Pineapple', 90, 'pineapples.jfif']
];

async function seed() {
  if (!process.env.MONGO_URI) throw new Error('Set MONGO_URI in server/.env before seeding.');
  await mongoose.connect(process.env.MONGO_URI);
  const threshold = Number(process.env.DEFAULT_LOW_STOCK_THRESHOLD || 20);
  for (const [category, name, price, image] of ingredients) {
    await Inventory.updateOne(
      { category, name },
      { $setOnInsert: { category, name, price, image: `/images/${image}`, quantity: 100, threshold, isActive: true } },
      { upsert: true }
    );
  }

  if (process.env.ADMIN_EMAIL || process.env.ADMIN_PASSWORD) {
    const email = String(process.env.ADMIN_EMAIL || '').trim().toLowerCase();
    const password = String(process.env.ADMIN_PASSWORD || '');
    if (!email || password.length < 12) throw new Error('Set ADMIN_EMAIL and a unique ADMIN_PASSWORD of at least 12 characters.');
    const existing = await User.findOne({ email });
    if (!existing) {
      await User.create({ name: 'Crust & Co. Admin', email, password: await bcrypt.hash(password, 12), role: 'admin', isEmailVerified: true });
      console.log(`Created admin account ${email}`);
    } else if (existing.role !== 'admin') {
      throw new Error('ADMIN_EMAIL is already used by a customer account. Choose a different email.');
    }
  }

  console.log(`Seeded ${ingredients.length} ingredient options without changing existing stock.`);
  await mongoose.disconnect();
}

seed().catch(async error => {
  console.error(error.message);
  await mongoose.disconnect().catch(() => {});
  process.exitCode = 1;
});
