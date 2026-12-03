export type OrgRole = "OWNER" | "ADMIN" | "MANAGER";
export type StaffRoleT = "MANAGER" | "WAITER" | "KITCHEN" | "CASHIER";

export type Permission =
  | "billing.manage"
  | "org.delete"
  | "org.members"
  | "restaurant.create"
  | "restaurant.manage"
  | "reports.view";

const MATRIX: Record<OrgRole, Permission[]> = {
  OWNER: ["billing.manage", "org.delete", "org.members", "restaurant.create", "restaurant.manage", "reports.view"],
  ADMIN: ["org.members", "restaurant.create", "restaurant.manage", "reports.view"],
  MANAGER: ["restaurant.manage", "reports.view"],
};

export function can(role: OrgRole, p: Permission) {
  return MATRIX[role].includes(p);
}

export type StaffPermission = "tables.open" | "tables.manage" | "kds" | "cashier" | "discount" | "calls";
const STAFF: Record<StaffRoleT, StaffPermission[]> = {
  MANAGER: ["tables.open", "tables.manage", "kds", "cashier", "discount", "calls"],
  WAITER: ["tables.open", "tables.manage", "calls"],
  KITCHEN: ["kds"],
  CASHIER: ["cashier", "calls"],
};
export function staffCan(role: StaffRoleT, p: StaffPermission, canDiscount = false) {
  if (p === "discount") return role === "MANAGER" || canDiscount;
  return STAFF[role].includes(p);
}

export const ROLE_LABEL: Record<OrgRole | StaffRoleT, string> = {
  OWNER: "Propietario",
  ADMIN: "Administrador",
  MANAGER: "Encargado",
  WAITER: "Camarero",
  KITCHEN: "Cocina",
  CASHIER: "Caja",
};
