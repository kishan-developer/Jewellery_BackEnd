import { Warehouse } from '../inventory/warehouse.model.js';
import { Branch } from './branch.model.js';

const DEFAULT_BRANCH_CODES = new Set(['HQ', 'LKO-HZ']);
const DEFAULT_WAREHOUSE_CODES = new Set(['HQ-VAULT', 'LKO-HZ-VAULT', 'MAIN-VAULT']);

export async function ensureAndSyncPrimaryLocation(store = {}) {
  const city = typeof store?.city === 'string' ? store.city.trim() : '';
  const address = typeof store?.address === 'string' ? store.address.trim() : '';
  const phone = typeof store?.phone === 'string' ? store.phone.trim() : '';

  const targetBranchName = city ? `${city} Showroom` : 'Main Showroom';
  const targetBranchAddress = address || city || '';
  const targetWarehouseName = city ? `${city} Main Vault` : 'Main Vault';

  let branch = await Branch.findOne({ code: { $in: [...DEFAULT_BRANCH_CODES] } }).sort({ createdAt: 1 });
  if (!branch && city) {
    // Also upgrade auto-fallback MAIN branch created with default "Primary Showroom" address.
    branch = await Branch.findOne({
      code: 'MAIN',
      name: 'Main Branch',
      address: 'Primary Showroom',
    });
  }

  const totalBranches = await Branch.countDocuments();
  if (!branch && totalBranches === 0) {
    branch = await Branch.create({
      name: targetBranchName,
      code: 'HQ',
      address: targetBranchAddress,
      phone,
    });
  } else if (branch && city) {
    const updates = {};
    const isAutoBranch =
      DEFAULT_BRANCH_CODES.has(branch.code) ||
      (branch.code === 'MAIN' && branch.address === 'Primary Showroom') ||
      /hazratganj|main showroom|main branch/i.test(branch.name);
    if (isAutoBranch && branch.name !== targetBranchName) {
      updates.name = targetBranchName;
    }
    if (
      !branch.address ||
      /^(lucknow|primary showroom)$/i.test(branch.address.trim()) ||
      /hazratganj/i.test(branch.address) ||
      (DEFAULT_BRANCH_CODES.has(branch.code) && targetBranchAddress && branch.address !== targetBranchAddress)
    ) {
      if (targetBranchAddress) updates.address = targetBranchAddress;
    }
    if (!branch.phone && phone) updates.phone = phone;
    if (Object.keys(updates).length > 0) {
      branch = await Branch.findByIdAndUpdate(branch._id, { $set: updates }, { returnDocument: 'after' });
    }
  }

  let warehouse = await Warehouse.findOne({ code: { $in: [...DEFAULT_WAREHOUSE_CODES] } }).sort({ createdAt: 1 });
  const totalWarehouses = await Warehouse.countDocuments();
  if (!warehouse && totalWarehouses === 0 && branch) {
    warehouse = await Warehouse.create({
      name: targetWarehouseName,
      code: 'HQ-VAULT',
      branch: branch._id,
      type: 'vault',
    });
  } else if (warehouse && city) {
    const isAutoWh =
      DEFAULT_WAREHOUSE_CODES.has(warehouse.code) ||
      /hazratganj|main vault/i.test(warehouse.name);
    if (isAutoWh && warehouse.name !== targetWarehouseName) {
      warehouse = await Warehouse.findByIdAndUpdate(
        warehouse._id,
        { $set: { name: targetWarehouseName } },
        { returnDocument: 'after' },
      );
    }
  }

  return { branch, warehouse };
}
