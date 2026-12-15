/**
 * Writes users/{uid}.adminCompanyIds from company memberships whose roles
 * include "admin". Storage rules use that list. Customer-user links stored as
 * plain company id strings are ignored.
 *
 * Auth: FIREBASE_SERVICE_ACCOUNT_KEY (raw JSON), otherwise Application Default
 * Credentials for an account that can write this Firebase project.
 *
 * Usage:
 *   node scripts/sync-admin-company-ids.mjs --dry-run
 *   node scripts/sync-admin-company-ids.mjs
 */
import { applicationDefault, cert, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

const projectId = 'internkontroll-8e12a';
const dryRun = process.argv.includes('--dry-run');
const serviceAccountJson = process.env.FIREBASE_SERVICE_ACCOUNT_KEY;

initializeApp({
  credential: serviceAccountJson ? cert(JSON.parse(serviceAccountJson)) : applicationDefault(),
  projectId,
});

const db = getFirestore();

const adminCompanyIdsFrom = (companyIds) => {
  if (!Array.isArray(companyIds)) return [];
  const ids = new Set();
  for (const entry of companyIds) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
    if (typeof entry.companyId !== 'string' || entry.companyId.length === 0) continue;
    const roles = Array.isArray(entry.roles) ? entry.roles : [];
    if (roles.includes('admin')) ids.add(entry.companyId);
  }
  return [...ids].sort();
};

const sameList = (current, next) => {
  if (!Array.isArray(current) || current.length !== next.length) return false;
  const sorted = [...current].map(String).sort();
  return sorted.every((value, index) => value === next[index]);
};

const unexpectedChars = new Set();
const noteChars = (value) => {
  for (const char of value) {
    if (!/[A-Za-z0-9_-]/.test(char)) unexpectedChars.add(char);
  }
};

const users = await db.collection('users').get();
let adminUsers = 0;
let alreadySynced = 0;
const pending = [];

for (const doc of users.docs) {
  const next = adminCompanyIdsFrom(doc.get('companyIds'));
  if (next.length === 0) continue;
  adminUsers += 1;
  next.forEach(noteChars);
  const current = doc.get('adminCompanyIds');
  if (sameList(current, next)) {
    alreadySynced += 1;
    continue;
  }
  pending.push({ ref: doc.ref, adminCompanyIds: next });
}

const courses = await db.collection('courses').select('companyId').get();
let coursesMissingCompany = 0;
for (const doc of courses.docs) {
  const companyId = doc.get('companyId');
  if (typeof companyId !== 'string' || companyId.length === 0) {
    coursesMissingCompany += 1;
    continue;
  }
  noteChars(companyId);
}

console.log(
  JSON.stringify({
    dryRun,
    users: users.size,
    adminUsers,
    alreadySynced,
    toUpdate: pending.length,
    courses: courses.size,
    coursesMissingCompany,
    unexpectedCompanyIdChars: [...unexpectedChars],
  }),
);

if (dryRun || pending.length === 0) {
  process.exit(0);
}

let written = 0;
while (pending.length) {
  const chunk = pending.splice(0, 400);
  const batch = db.batch();
  for (const item of chunk) {
    batch.update(item.ref, { adminCompanyIds: item.adminCompanyIds });
  }
  await batch.commit();
  written += chunk.length;
}

console.log(JSON.stringify({ written }));
