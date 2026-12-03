import { describeStorageContract } from './contract.ts';
import { MemoryStorage } from './memory.ts';

describeStorageContract('MemoryStorage', () => new MemoryStorage());
