import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { readFileSync } from 'node:fs';
import { doc, setDoc, getDoc, updateDoc } from 'firebase/firestore';

const env = await initializeTestEnvironment({
  projectId: 'demo-veedu',
  firestore: { rules: readFileSync(new URL('../firestore.households.rules', import.meta.url), 'utf8'), host: '127.0.0.1', port: 8080 },
});

const ctx = (id, email) => env.authenticatedContext(id, { email, email_verified: true }).firestore();
const alice = ctx('alice', 'alice@x.com');   // head of fam1
const bob = ctx('bob', 'bob@x.com');         // has an email invite to fam1
const carol = ctx('carol', 'carol@x.com');   // no invite
const FULL = { medicines: 3, milk: 3, money: 3, personal: 3, goldpower: 1, ledger: 3 };
const soon = new Date(Date.now() + 864e5);   // +1 day
const past = new Date(Date.now() - 1000);

async function seed() {
  await env.withSecurityRulesDisabled(async (c) => {
    const db = c.firestore();
    await setDoc(doc(db, 'families/fam1'), { name: 'Alice veedu', headUids: ['alice'], memberCount: 1 });
    await setDoc(doc(db, 'families/fam1/members/alice'), { uid: 'alice', name: 'Alice', role: 'head', emoji: '👑', perms: FULL, caps: { money: true, settings: true, family: true } });
    await setDoc(doc(db, 'invites_by_email/bob@x.com'), { familyId: 'fam1', role: 'adult', invitedBy: 'alice' });
    await setDoc(doc(db, 'invites_by_code/GOOD1'), { familyId: 'fam1', role: 'adult', invitedBy: 'alice', revoked: false, expiresAt: soon });
    await setDoc(doc(db, 'invites_by_code/EXPIRED'), { familyId: 'fam1', role: 'adult', invitedBy: 'alice', revoked: false, expiresAt: past });
    await setDoc(doc(db, 'families/fam1/data/note'), { name: 'Dolo' });
  });
}
const member = (extra) => ({ uid: 'x', name: 'X', role: 'adult', emoji: '🧑', perms: FULL, caps: { money: true, settings: true, family: false }, ...extra });

let pass = 0, fail = 0;
async function t(name, fn) { await env.clearFirestore(); await seed(); try { await fn(); console.log('  ✓', name); pass++; } catch (e) { console.log('  ✗', name, '\n      ', String(e.message).split('\n')[0]); fail++; } }

console.log('Households rules:');
await t('signed-in user starts their own family (sole head)', () => assertSucceeds(setDoc(doc(bob, 'families/fam2'), { name: 'Bob veedu', headUids: ['bob'], memberCount: 1 })));
await t('cannot create a family naming someone ELSE as head', () => assertFails(setDoc(doc(bob, 'families/fam3'), { name: 'x', headUids: ['alice'], memberCount: 1 })));
await t('head reads own family', () => assertSucceeds(getDoc(doc(alice, 'families/fam1'))));
await t('non-member CANNOT read the family', () => assertFails(getDoc(doc(carol, 'families/fam1'))));
await t('head reads any member doc', () => assertSucceeds(getDoc(doc(alice, 'families/fam1/members/alice'))));
await t('non-head CANNOT read another member doc', () => assertFails(getDoc(doc(carol, 'families/fam1/members/alice'))));
await t('email-invited user joins (creates own member doc)', () => assertSucceeds(setDoc(doc(bob, 'families/fam1/members/bob'), member({ uid: 'bob', email: 'bob@x.com' }))));
await t('join BLOCKED: self-grant role:head', () => assertFails(setDoc(doc(bob, 'families/fam1/members/bob'), member({ uid: 'bob', role: 'head' }))));
await t('join BLOCKED: self-grant caps.family', () => assertFails(setDoc(doc(bob, 'families/fam1/members/bob'), member({ uid: 'bob', caps: { money: true, settings: true, family: true } }))));
await t('join BLOCKED: no invite at all', () => assertFails(setDoc(doc(carol, 'families/fam1/members/carol'), member({ uid: 'carol' }))));
await t('join via valid CODE', () => assertSucceeds(setDoc(doc(carol, 'families/fam1/members/carol'), member({ uid: 'carol', viaCode: 'GOOD1' }))));
await t('join via EXPIRED code BLOCKED', () => assertFails(setDoc(doc(carol, 'families/fam1/members/carol'), member({ uid: 'carol', viaCode: 'EXPIRED' }))));
await t('cannot create member in a family you were not invited to for someone else', () => assertFails(setDoc(doc(carol, 'families/fam1/members/alice'), member({ uid: 'alice' }))));
await t('last-head guard: update cannot empty headUids', () => assertFails(updateDoc(doc(alice, 'families/fam1'), { headUids: [] })));
await t('head can add a second head', () => assertSucceeds(updateDoc(doc(alice, 'families/fam1'), { headUids: ['alice', 'bob'] })));
await t('head reads shared family data', () => assertSucceeds(getDoc(doc(alice, 'families/fam1/data/note'))));
await t('non-member CANNOT read family data', () => assertFails(getDoc(doc(carol, 'families/fam1/data/note'))));
await t('owner reads own user doc', () => assertSucceeds(getDoc(doc(alice, 'users/alice'))));
await t('cannot read another user doc', () => assertFails(getDoc(doc(bob, 'users/alice'))));
await t('invitee reads their own email invite', () => assertSucceeds(getDoc(doc(bob, 'invites_by_email/bob@x.com'))));
await t('cannot read someone else’s email invite', () => assertFails(getDoc(doc(carol, 'invites_by_email/bob@x.com'))));

console.log(`\n${pass} passed, ${fail} failed`);
await env.cleanup();
process.exit(fail ? 1 : 0);
