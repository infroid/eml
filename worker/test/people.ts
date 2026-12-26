// Made-up people and a made-up flat for the agreement tests. Nothing here belongs to anybody.
import type { Details, Terms } from '../src/schemas';

export const OWNER: Details = {
  name: 'Asha Rao', age: 41, gender: 'female', phone: '9800000001', pan: 'ABCPR1234F',
  home: { line: '12 Lake Road', city: 'Nashik', taluka: 'Nashik', district: 'Nashik', state: 'Maharashtra', pincode: '422001' },
};
export const TENANT: Details = {
  name: 'Meera Kale', age: 27, gender: 'female', phone: '9800000002', pan: 'FGHPK5678Q',
  home: { line: '7 Hill View', city: 'Pune', taluka: 'Haveli', district: 'Pune', state: 'Maharashtra', pincode: '411005', policeStation: 'Shivajinagar' },
  work: 'Designer at a studio in Baner', kin: { name: 'Leela Kale', age: 58, relation: 'Mother' },
};
export const TERMS: Terms = {
  premises: { flat: 'B-502', floor: 5, building: 'Test Society', areaSqft: 800, road: 'Baner Road', address: 'Test Society, Baner', surveyNumber: '10/2', village: 'Baner', taluka: 'Haveli', district: 'Pune', state: 'Maharashtra', pincode: '411045', policeStation: 'Baner', municipal: true },
  start: '2027-02-01', months: 11, rent: 30000, dueDay: 5, deposit: 90000, depositBy: 'bank', refundDays: 7, maintenanceBy: 'owner', repairLimit: 1000, lockIn: 6, notice: 1, renewalPercent: 5,
  items: ['Geyser in one bathroom', 'Three ceiling fans'], extra: ['One cat may live in the premises.'], costsBy: 'both', place: 'Pune',
};
