/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type Role = 'Admin' | 'Store In-Charge' | 'Site Engineer' | 'Accounts User';

export interface User {
  id: string;
  username: string;
  email: string;
  name: string;
  role: Role;
}

export interface Vendor {
  id: string;
  name: string;
  code: string;
  mobile: string;
  email: string;
  createdAt: string;
  updatedAt: string;
}

export interface NewMaterialMaster {
  itemCode: string;
  description: string;
  unit: string;
  unitPrice: number;
}

export interface NewMaterialTracking {
  id: string;
  vendorId: string; // references Vendor.id
  itemCode: string; // references NewMaterialMaster.itemCode
  issuedQuantity: number;
  consumedQuantity: number;
  balanceQuantity: number; // auto calculated (issued - consumed)
  remarks: string;
  createdAt: string;
  updatedAt: string;
}

export interface DismantledMaterialMaster {
  id: string;
  description: string;
  unit: string;
  unitPrice?: number;
}

export interface DismantledMaterialTracking {
  id: string;
  vendorId: string; // references Vendor.id
  materialId: string; // references DismantledMaterialMaster.id
  dismantledQuantity: number;
  returnedQuantity: number;
  balanceQuantity: number; // auto calculated (dismantled - returned)
  remarks: string;
  createdAt: string;
  updatedAt: string;
}

export interface BalanceBillEntry {
  id: string;
  vendorId: string; // references Vendor.id
  unbilledAmount: number;
  pending10Amount: number;
  pending20Amount: number;
  pendingTransAmount: number;
  totalPendingAmount: number; // auto calculated sum
  remarks: string;
  lastUpdatedDate: string;
  createdAt: string;
  updatedAt: string;
}

export type ViewPage =
  | 'dashboard'
  | 'vendors'
  | 'materials'
  | 'billing'
  | 'reports'
  | 'settings';
