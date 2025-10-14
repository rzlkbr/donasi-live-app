export interface Group {
  id: string;
  name: string;
  target: number;
  current: number;
  totalDonations: number;
  createdAt: Date;
}

export interface Donator {
  id: string;
  name: string;
  groupId: string | null;  // null for individual donors
  groupName: string | null;  // null for individual donors
  totalDonations: number;
  donationCount: number;
  createdAt: Date;
  lastUpdated?: Date;
}

export interface Donation {
  id: string;
  donatorId: string;
  donatorName: string;
  amount: number;
  groupId: string | null;  // null for individual donors
  groupName: string | null;  // null for individual donors
  notes?: string;
  createdAt: Date;
  createdBy?: string;
  createdByEmail?: string;
}

export interface Target {
  id: string;
  groupId: string;
  amount: number;
  description?: string;
  createdAt: Date;
}

export interface Admin {
  id: string;
  email: string;
  name: string;
  role: 'admin' | 'super_admin';
  createdAt: Date;
}