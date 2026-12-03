import 'fake-indexeddb/auto';
import { describeStorageContract } from '@pillowfund/core/testing';
import { DexieStorage } from './dexieStorage';

// fake-indexeddb gives Node a real IndexedDB implementation; each test gets its own database.
let count = 0;
describeStorageContract('DexieStorage', () => new DexieStorage(`test-${++count}`));
