// Who is signed in. sessionStorage is cleared when the tab closes.
const read = (key) => {
  try { return JSON.parse(sessionStorage.getItem(key)); } catch { return null; }
};

export const getToken = () => read('token');
export const getUser = () => (getToken() ? read('user') : null);

export function signIn({ token, user }) {
  sessionStorage.setItem('token', JSON.stringify(token));
  sessionStorage.setItem('user', JSON.stringify(user));
}

export const signOut = () => sessionStorage.clear();

export function getFacility() {
  const facilities = getUser()?.facilities ?? [];
  return facilities.find((f) => f.facilityId === read('facilityId')) ?? facilities[0] ?? null;
}

export const setFacility = (id) => sessionStorage.setItem('facilityId', JSON.stringify(id));

// Only decides what to SHOW. The backend must enforce the same rule.
export const canDecideOrders = () => ['admin', 'facility_manager', 'procurement_officer'].includes(getFacility()?.role);

// Only decides what to SHOW. The backend must enforce the same rule.
export const canEditStock = () => ['admin', 'facility_manager', 'stock_officer'].includes(getFacility()?.role);
