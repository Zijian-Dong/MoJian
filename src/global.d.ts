import type { MojianApi } from '../shared/types';

declare global {
  interface Window {
    mojian: MojianApi;
  }
}

export {};
