// Who may SEE what. One table, so a rule changes in one place.
// This is for usability only: the backend must enforce the same rules.
import { getUser, getFacility } from './session.js';

const ALL = ['facility_manager', 'stock_officer', 'procurement_officer', 'provider'];

export const PERMISSIONS = {
  'inventory.view': ALL,
  'medicines.add': ['facility_manager', 'stock_officer'],
  'stock.edit': ['facility_manager', 'stock_officer'],
  'procurement.view': ['facility_manager', 'stock_officer', 'procurement_officer'],
  'procurement.decide': ['facility_manager', 'procurement_officer'],
};

export function can(permission) {
  if (!getUser()) return false;
  const role = getFacility()?.role;
  if (getUser().globalRole === 'admin' || role === 'admin') return true;
  return PERMISSIONS[permission]?.includes(role) ?? false; // unknown means no
}

export const roleLabel = (role) => (role ?? '').replaceAll('_', ' ');
