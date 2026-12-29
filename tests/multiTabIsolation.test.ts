import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEMO_SESSION_KEY,
  LocalDemoEngine,
  readDemoSessionPointer,
  writeDemoSessionPointer,
  type DemoTabSessionStorage,
} from '../src/lib/localDemoDb';

function createMemoryTabStorage(): DemoTabSessionStorage {
  const store = new Map<string, string>();
  return {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => {
      store.set(key, value);
    },
    removeItem: (key) => {
      store.delete(key);
    },
  };
}

test('Multi-tab isolation: Tab A (Patient) and Tab B (Doctor) keep completely independent sessions', () => {
  const tabAStorage = createMemoryTabStorage();
  const tabBStorage = createMemoryTabStorage();

  const engine = new LocalDemoEngine();
  const sunita = engine.toAuthUser(engine.getAccountByEmail('patient.sunita@hospital.demo')!);
  const drMehta = engine.toAuthUser(engine.getAccountByEmail('dr.mehta@hospital.demo')!);

  // Login Patient in Tab A
  writeDemoSessionPointer(
    { accountId: sunita.id, email: sunita.email, role: sunita.role, name: sunita.name },
    tabAStorage,
  );
  // Login Doctor in Tab B
  writeDemoSessionPointer(
    { accountId: drMehta.id, email: drMehta.email, role: drMehta.role, name: drMehta.name },
    tabBStorage,
  );

  // Verify independent identities
  const ptrA = readDemoSessionPointer(tabAStorage);
  const ptrB = readDemoSessionPointer(tabBStorage);
  assert.equal(ptrA?.email, 'patient.sunita@hospital.demo');
  assert.equal(ptrA?.role, 'Patient');
  assert.equal(ptrB?.email, 'dr.mehta@hospital.demo');
  assert.equal(ptrB?.role, 'Doctor');

  // Verify session key is stored independently inside each tab storage
  assert.ok(tabAStorage.getItem(DEMO_SESSION_KEY));
  assert.ok(tabBStorage.getItem(DEMO_SESSION_KEY));
});

test('Multi-tab logout isolation: logging out Tab A does NOT log out Tab B and preserves shared data', () => {
  const tabAStorage = createMemoryTabStorage();
  const tabBStorage = createMemoryTabStorage();
  const engine = new LocalDemoEngine();
  const sunita = engine.toAuthUser(engine.getAccountByEmail('patient.sunita@hospital.demo')!);
  const drMehta = engine.toAuthUser(engine.getAccountByEmail('dr.mehta@hospital.demo')!);

  writeDemoSessionPointer(
    { accountId: sunita.id, email: sunita.email, role: sunita.role, name: sunita.name },
    tabAStorage,
  );
  writeDemoSessionPointer(
    { accountId: drMehta.id, email: drMehta.email, role: drMehta.role, name: drMehta.name },
    tabBStorage,
  );

  const patientToken = engine.getPatientPortalData(sunita).tokens[0];
  assert.ok(patientToken);
  engine.sendPatientPortalMessage(sunita, patientToken.id, 'Waiting near corridor B');

  // Logout Tab A ONLY
  writeDemoSessionPointer(null, tabAStorage);

  // Tab A is logged out, Tab B remains Doctor, and shared message is still present
  assert.equal(readDemoSessionPointer(tabAStorage), null);
  assert.equal(readDemoSessionPointer(tabBStorage)?.email, 'dr.mehta@hospital.demo');
  const docMsgs = engine.getTokenMessagesForStaff(drMehta, patientToken.id);
  assert.ok(docMsgs.some((m) => m.body === 'Waiting near corridor B'));
});

test('Multi-tab refresh persistence & shared queue/message synchronization across tabs', () => {
  const tabAStorage = createMemoryTabStorage();
  const tabBStorage = createMemoryTabStorage();

  // Initial shared IndexedDB snapshot
  const tabAEngine = new LocalDemoEngine();
  const sunita = tabAEngine.toAuthUser(tabAEngine.getAccountByEmail('patient.sunita@hospital.demo')!);
  const drMehta = tabAEngine.toAuthUser(tabAEngine.getAccountByEmail('dr.mehta@hospital.demo')!);

  writeDemoSessionPointer(
    { accountId: sunita.id, email: sunita.email, role: sunita.role, name: sunita.name },
    tabAStorage,
  );
  writeDemoSessionPointer(
    { accountId: drMehta.id, email: drMehta.email, role: drMehta.role, name: drMehta.name },
    tabBStorage,
  );

  // Tab A (Patient) sends message -> saved to shared snapshot
  const tokA015 = tabAEngine.getPatientPortalData(sunita).tokens.find((t) => t.token_number === 'A-015')!;
  tabAEngine.sendPatientPortalMessage(sunita, tokA015.id, 'Hello from Tab A');

  // Tab B reloads snapshot from IndexedDB (simulating BroadcastChannel sync)
  const tabBEngine = new LocalDemoEngine(structuredClone(tabAEngine.getSnapshot()));
  const docSession = readDemoSessionPointer(tabBStorage)!;
  assert.equal(docSession.role, 'Doctor');

  // Tab B sees patient message & sends reply
  const msgsInB = tabBEngine.getTokenMessagesForStaff(drMehta, tokA015.id);
  assert.ok(msgsInB.some((m) => m.body === 'Hello from Tab A'));
  tabBEngine.postTokenMessageForStaff(drMehta, tokA015.id, 'Reply from Tab B Doctor');

  // Simulate Tab A page refresh: session pointer survives and synced snapshot contains reply
  const refreshedTabAEngine = new LocalDemoEngine(structuredClone(tabBEngine.getSnapshot()));
  assert.equal(readDemoSessionPointer(tabAStorage)?.email, 'patient.sunita@hospital.demo');
  const refreshedMsgs = refreshedTabAEngine.getPatientPortalData(sunita).messages_by_token[tokA015.id];
  assert.ok(refreshedMsgs.some((m) => m.body === 'Reply from Tab B Doctor'));
});
