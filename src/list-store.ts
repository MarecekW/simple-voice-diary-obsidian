// Where the list is kept between starts: this device's own database, never a file of the vault,
// which would carry one device's place in the changes to another and lose entries there.
import type { List } from "./list";

export interface ListStore {
  read(key: string): Promise<List | undefined>;
  write(key: string, list: List): Promise<void>;
  remove(key: string): Promise<void>;
}

const DATABASE = "simple-voice-diary-integration";
const LISTS = "lists";

const done = <T>(request: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("database"));
  });

async function inStore<T>(
  mode: IDBTransactionMode,
  act: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const opening = indexedDB.open(DATABASE, 1);
  opening.onupgradeneeded = () => opening.result.createObjectStore(LISTS);
  const database = await done(opening);
  try {
    const transaction = database.transaction(LISTS, mode);
    const saved = new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => resolve();
      transaction.onabort = () =>
        reject(transaction.error ?? new Error("database"));
    });
    const [result] = await Promise.all([
      done(act(transaction.objectStore(LISTS))),
      saved,
    ]);
    return result;
  } finally {
    database.close();
  }
}

export const deviceLists: ListStore = {
  read: (key) =>
    inStore(
      "readonly",
      (store) => store.get(key) as IDBRequest<List | undefined>,
    ),
  write: async (key, list) => {
    await inStore("readwrite", (store) => store.put(list, key));
  },
  remove: (key) => inStore("readwrite", (store) => store.delete(key)),
};
