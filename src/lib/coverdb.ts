import { clear, createStore, get, set } from 'idb-keyval';
// Couvertures réduites, conservées sur l'appareil.
const db = createStore('bibulle-couvertures', 'covers');
export const readCover = (id: string) => get<Blob>(id, db);
export const writeCover = (id: string, b: Blob) => set(id, b, db);
export const clearCovers = () => clear(db);
