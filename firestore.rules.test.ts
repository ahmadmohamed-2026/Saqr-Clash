import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

const rules = fs.readFileSync('firestore.rules', 'utf8');

test('Dirty Dozen + Social structural security assertions on firestore.rules', () => {
  // 1. Global default deny catch-all
  assert.match(rules, /match \/\$\{document=\*\*\}|match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;/);
  // 2. Non-anonymous authenticated player requirement on writes
  assert.match(rules, /request\.auth\.token\.firebase\.sign_in_provider != 'anonymous'/);
  // 3. No blanket list on /users, /users/{userId}/private, or /playerDirectory
  assert.match(rules, /match \/users\/\{userId\}[\s\S]*allow list:\s*if false;/);
  assert.match(rules, /match \/private\/\{docId\}[\s\S]*allow list:\s*if false;/);
  assert.match(rules, /match \/playerDirectory\/\{playerCode\}[\s\S]*allow list:\s*if false;/);
  // 4. Bounded coin, xp, kills, assists updates (anti-infinite coins)
  assert.match(rules, /incoming\(\)\.coins <= existing\(\)\.coins \+ 2500/);
  assert.match(rules, /incoming\(\)\.xp <= existing\(\)\.xp \+ 2500/);
  assert.match(rules, /incoming\(\)\.assists <= existing\(\)\.assists \+ 200/);
  // 5. Strict raster-only avatar data URI check
  assert.match(rules, /\^data:image\/\(jpeg\|png\|webp\);base64/);
  // 6. Immutable uid & createdAt + strict server timestamp
  assert.match(rules, /incoming\(\)\.uid == existing\(\)\.uid/);
  assert.match(rules, /incoming\(\)\.createdAt == existing\(\)\.createdAt/);
  assert.match(rules, /incoming\(\)\.updatedAt == request\.time/);
  // 7. Subcollection Master Gate + Query Enforcer
  assert.match(rules, /existsAfter\(\/databases\/\$\(database\)\/documents\/users\/\$\(userId\)\)/);
  assert.match(rules, /allow list:\s*if isOwner\(userId\) && resource\.data\.ownerId == request\.auth\.uid;/);
  // 8. Non-PII Player Directory exact Player ID guard & ownership lock
  assert.match(rules, /isValidPlayerCode\(playerCode\)/);
  assert.match(rules, /existing\(\)\.uid == request\.auth\.uid/);
  // 9. Participant-gated friendships & recipient-only acceptance
  assert.match(rules, /match \/friendships\/\{friendshipId\}[\s\S]*request\.auth\.uid in resource\.data\.participants/);
  assert.match(rules, /request\.auth\.uid == existing\(\)\.recipientUid[\s\S]*existing\(\)\.status == 'pending'[\s\S]*incoming\(\)\.status == 'accepted'/);
  // 10. Friend-only room invitations + terminal state locking
  assert.match(rules, /match \/invites\/\{inviteId\}[\s\S]*get\(\/databases\/\$\(database\)\/documents\/friendships\/\$\(incoming\(\)\.friendshipId\)\)\.data\.status == 'accepted'/);
  assert.match(rules, /existing\(\)\.status == 'pending'[\s\S]*incoming\(\)\.status in \['accepted', 'declined'\]/);
});
