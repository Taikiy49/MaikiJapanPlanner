export type Album = { id: string; name: string; tripId?: string };
export type Photo = { id: string; albumId: string; file: File; addedAt: number };

function openPhotoDatabase() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("miaki-photos", 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore("albums", { keyPath: "id" });
      const photos = request.result.createObjectStore("photos", { keyPath: "id" });
      photos.createIndex("albumId", "albumId");
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function transaction<T>(
  stores: string[],
  mode: IDBTransactionMode,
  operation: (tx: IDBTransaction) => IDBRequest<T>,
) {
  const database = await openPhotoDatabase();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = database.transaction(stores, mode);
      tx.onabort = () => reject(tx.error ?? new Error("Photo storage transaction was interrupted."));
      try {
        const request = operation(tx);
        tx.oncomplete = () => resolve(request.result);
      } catch (error) {
        tx.abort();
        reject(error);
      }
    });
  } finally {
    database.close();
  }
}

export function loadAlbums() {
  return transaction<Album[]>(["albums"], "readonly", (tx) => tx.objectStore("albums").getAll());
}

export function loadPhotos(albumId: string) {
  return transaction<Photo[]>(["photos"], "readonly", (tx) => tx.objectStore("photos").index("albumId").getAll(albumId));
}

export function saveAlbum(album: Album) {
  return transaction(["albums"], "readwrite", (tx) => tx.objectStore("albums").add(album));
}

export function savePhotos(album: Album, photos: Photo[]) {
  return transaction(["albums", "photos"], "readwrite", (tx) => {
    const request = tx.objectStore("albums").put(album);
    for (const photo of photos) tx.objectStore("photos").add(photo);
    return request;
  });
}
