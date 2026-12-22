import dotenv from 'dotenv';

dotenv.config({ path: new URL('../../.env', import.meta.url) });

if (!process.env.MONGODB_URI) {
  throw new Error('Missing MONGODB_URI in .env file');
}

const [
  { connectDatabase, disconnectDatabase },
  { Banner },
  { Branch },
  { Category },
  { Warehouse },
  { MetalRate },
  { Role },
  { seedSystemRoles },
  { StoreSetting },
  { User },
  { hashPassword },
] = await Promise.all([
  import('../config/database.js'),
  import('../modules/banners/banner.model.js'),
  import('../modules/branches/branch.model.js'),
  import('../modules/categories/category.model.js'),
  import('../modules/inventory/warehouse.model.js'),
  import('../modules/metalRates/metalRate.model.js'),
  import('../modules/roles/role.model.js'),
  import('../modules/roles/role.service.js'),
  import('../modules/settings/setting.model.js'),
  import('../modules/users/user.model.js'),
  import('../modules/users/user.service.js'),
]);

const upsert = (model, filter, data) =>
  model.findOneAndUpdate(filter, { $setOnInsert: data }, { upsert: true, returnDocument: 'after' });

await connectDatabase(process.env.MONGODB_URI);
await seedSystemRoles();

const branch = await upsert(Branch, { code: 'LKO-HZ' }, { name: 'Hazratganj Flagship', address: 'Lucknow' });
await upsert(Warehouse, { code: 'LKO-HZ-VAULT' }, { name: 'Hazratganj Main Vault', branch: branch._id, type: 'showroom' });

for (const name of ['Rings', 'Necklaces', 'Earrings', 'Bracelets', 'Pendants', 'Bangles', 'Mangalsutra', 'Chains']) {
  await upsert(Category, { slug: name.toLowerCase() }, { name });
}

await upsert(StoreSetting, { key: 'store' }, { key: 'store', brandName: 'Dhammawat Jewellers', city: 'Lucknow' });

if (!(await MetalRate.exists({ metal: 'gold' }))) {
  const now = new Date();
  await MetalRate.insertMany([
    { metal: 'gold', carat: null, ratePerGram: 12660, effectiveFrom: now, note: 'Initial Lucknow 24K base rate' },
    { metal: 'gold', carat: 24, ratePerGram: 12660, effectiveFrom: now, note: 'Initial 24K rate' },
    { metal: 'gold', carat: 18, ratePerGram: 9495, effectiveFrom: now, note: 'Initial 18K rate' },
    { metal: 'gold', carat: 14, ratePerGram: 7385, effectiveFrom: now, note: 'Initial 14K rate' },
  ]);
}

if (!(await Banner.exists({ slot: 'hero' }))) {
  await Banner.insertMany([
    { slot: 'hero', title: 'Jewellery made to be treasured', image: '/Banners/Banner_1.jpeg', href: '/products', sortOrder: 0, isActive: true },
    { slot: 'hero', title: 'New arrivals for the season', image: '/Banners/a2.jpeg', href: '/products?collection=new', sortOrder: 1, isActive: true },
    { slot: 'hero', title: 'Bestsellers our customers adore', image: '/Banners/a1.jpeg', href: '/products?collection=bestsellers', sortOrder: 2, isActive: true },
    { slot: 'hero', title: 'Handcrafted gold necklaces', image: '/Banners/a3.jpeg', href: '/products?category=necklaces', sortOrder: 3, isActive: true },
    { slot: 'hero', title: 'Earrings & bracelets that shine', image: '/Banners/a4.jpeg', href: '/products?category=earrings', sortOrder: 4, isActive: true },
  ]);
}

const admin = await Role.findOne({ name: 'admin' });
if (await User.exists({ role: admin._id })) {
  console.log('An admin user already exists; skipping admin creation.');
} else {
  const { SEED_ADMIN_EMAIL: email, SEED_ADMIN_PASSWORD: password } = process.env;
  if (!email || !password || password.length < 12) {
    throw new Error('Set SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD (12+ characters) in .env to create the first admin.');
  }
  await User.create({ name: 'Administrator', email, role: admin._id, passwordHash: await hashPassword(password) });
  console.log(`Created admin user ${email}.`);
}

console.log('Seed complete.');
await disconnectDatabase();
