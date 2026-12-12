"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Camera, Download, FolderPlus, ImagePlus, X } from "lucide-react";
import { loadAlbums, loadPhotos, saveAlbum, savePhotos, type Album, type Photo } from "@/lib/photo-storage";

function PhotoImage({ photo, preview = false }: { photo: Photo; preview?: boolean }) {
  const image = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const objectUrl = URL.createObjectURL(photo.file);
    if (image.current) image.current.src = objectUrl;
    return () => URL.revokeObjectURL(objectUrl);
  }, [photo.file]);

  return preview ? (
    <>
      {/* These images are browser-local object URLs. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img ref={image} alt={photo.file.name} />
      <button type="button" className="photo-download" onClick={() => {
        const url = image.current?.getAttribute("src");
        if (!url) return;
        const link = document.createElement("a");
        link.href = url;
        link.download = photo.file.name;
        link.click();
      }}><Download size={16} aria-hidden="true" /> Download photo</button>
    </>
  ) : (
    // eslint-disable-next-line @next/next/no-img-element
    <img ref={image} alt="" loading="lazy" />
  );
}

export default function Photos({
  trips,
  activeTripId,
}: {
  trips: { id: string; name: string }[];
  activeTripId: string;
}) {
  const [savedAlbums, setSavedAlbums] = useState<Album[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [gallery, setGallery] = useState<{ albumId: string; photos: Photo[] }>();
  const [viewing, setViewing] = useState<Photo | null>(null);
  const [albumName, setAlbumName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const preview = useRef<HTMLDialogElement>(null);
  const picker = useRef<HTMLInputElement>(null);

  const tripAlbums = trips.map((trip) => ({ id: `trip:${trip.id}`, name: trip.name, tripId: trip.id }));
  const albums: Album[] = [...tripAlbums, ...savedAlbums.filter((album) => !tripAlbums.some((trip) => trip.id === album.id))];
  const album = albums.find((entry) => entry.id === selectedId)
    ?? albums.find((entry) => entry.tripId === activeTripId)
    ?? albums[0];
  const albumId = album?.id;
  const photos = gallery?.albumId === albumId ? gallery?.photos : undefined;

  useEffect(() => {
    let current = true;
    loadAlbums()
      .then((items) => { if (current) setSavedAlbums(items); })
      .catch(() => { if (current) setError("Photo storage is unavailable in this browser."); });
    return () => { current = false; };
  }, []);

  useEffect(() => {
    if (!albumId) return;
    let current = true;
    loadPhotos(albumId)
      .then((items) => {
        if (current) setGallery({ albumId, photos: items.sort((a, b) => b.addedAt - a.addedAt) });
      })
      .catch(() => { if (current) setError("Could not open this album."); });
    return () => { current = false; };
  }, [albumId]);

  async function createAlbum(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = albumName.trim();
    if (!name) return;
    setBusy(true);
    setError("");
    setStatus("");
    try {
      const created = { id: `album:${crypto.randomUUID()}`, name };
      await saveAlbum(created);
      setSavedAlbums((items) => [...items, created]);
      setSelectedId(created.id);
      setAlbumName("");
      setStatus("Album created.");
    } catch {
      setError("Could not create the album. Check that browser storage is available.");
    } finally {
      setBusy(false);
    }
  }

  async function addPhotos(files: File[]) {
    if (!album || !files.length) return;
    setError("");
    setStatus("");
    const images = files.filter((file) => file.type.startsWith("image/") && file.size > 0);
    if (!images.length) {
      setError("Choose one or more image files.");
      return;
    }
    setBusy(true);
    try {
      const addedAt = Date.now();
      const additions = images.map((file) => ({ id: crypto.randomUUID(), albumId: album.id, file, addedAt }));
      await savePhotos(album, additions);
      const items = await loadPhotos(album.id);
      setGallery({ albumId: album.id, photos: items.sort((a, b) => b.addedAt - a.addedAt) });
      setStatus(`Added ${images.length} ${images.length === 1 ? "photo" : "photos"}.`);
      if (images.length < files.length) setError("Other files were skipped because they are empty or aren’t images.");
    } catch (failure) {
      setError(failure instanceof DOMException && failure.name === "QuotaExceededError"
        ? "This browser ran out of storage. Try fewer or smaller photos."
        : "Could not save the photos. Check that browser storage is available.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page photos-page">
      <header className="photos-heading">
        <div>
          <h1 className="sr-only">Photos</h1>
          <p>Stored in this browser on this device.</p>
        </div>
        <form onSubmit={createAlbum} className="photos-create">
          <input aria-label="New album name" placeholder="New album name" value={albumName} onChange={(event) => setAlbumName(event.target.value)} maxLength={80} required />
          <button className="primary" disabled={busy || !albumName.trim()}><FolderPlus size={18} aria-hidden="true" /> Create album</button>
        </form>
      </header>
      <section className="card photos-album" aria-label="Photo album">
        <div className="photos-toolbar">
          <label>
            Album
            <select value={albumId ?? ""} disabled={!albums.length || busy} onChange={(event) => { setSelectedId(event.target.value); setError(""); setStatus(""); }}>
              {!albums.length && <option value="">No albums yet</option>}
              {albums.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}{entry.tripId ? " · Trip" : ""}</option>)}
            </select>
          </label>
          <input ref={picker} type="file" accept="image/*" multiple hidden onChange={(event) => {
            const files = Array.from(event.currentTarget.files ?? []);
            event.currentTarget.value = "";
            void addPhotos(files);
          }} />
          <button type="button" className="primary" disabled={!album || busy || !photos} onClick={() => picker.current?.click()}>
            <ImagePlus size={18} aria-hidden="true" /> Add photos
          </button>
        </div>
        {error && <p className="photos-error" role="alert">{error}</p>}
        {status && <p role="status">{status}</p>}
        {photos?.length ? (
          <div className="photo-grid">
            {photos.map((photo) => (
              <button type="button" key={photo.id} aria-label={`View ${photo.file.name}`} onClick={() => {
                setViewing(photo);
                preview.current?.showModal();
              }}><PhotoImage photo={photo} /><span>{photo.file.name}</span></button>
            ))}
          </div>
        ) : (
          <div className="photos-empty">
            <Camera size={28} aria-hidden="true" />
            <p>{!album ? "Create an album to start adding photos." : photos ? "No photos in this album yet." : error ? "Album unavailable." : "Loading photos…"}</p>
          </div>
        )}
      </section>
      <dialog className="photo-preview" aria-label="Photo preview" ref={preview} onClose={() => setViewing(null)}>
        <button type="button" aria-label="Close photo" onClick={() => preview.current?.close()}><X size={22} aria-hidden="true" /></button>
        {viewing && <PhotoImage photo={viewing} preview />}
      </dialog>
    </div>
  );
}
