import { useRef, useState, type DragEvent } from "react";
import { ImagePlus } from "lucide-react";

const apiBase = import.meta.env.VITE_API_BASE_URL || (import.meta.env.PROD ? window.location.origin : "http://localhost:4000");

export function PhotoPicker({ name, initialValue = "", multiple = false }: { name: string; initialValue?: string; multiple?: boolean }) {
  const [value, setValue] = useState(initialValue);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [fileName, setFileName] = useState("");
  const input = useRef<HTMLInputElement>(null);

  async function upload(file?: File) {
    if (!file || busy) return;
    setError("");
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 5 * 1024 * 1024) {
      setError("Choose a JPEG, PNG or WebP image up to 5 MB.");
      return;
    }
    setBusy(true);
    try {
      const response = await fetch(`${apiBase}/api/admin/photos`, {
        method: "POST", credentials: "include", headers: { "Content-Type": file.type }, body: file,
      });
      const raw = await response.text();
      let result: { imageUrl?: string; error?: string } = {};
      try { result = JSON.parse(raw); } catch {
        if (!response.ok) throw new Error(`Photo upload failed (${response.status}). ${raw.slice(0, 160)}`);
      }
      if (!response.ok || !result.imageUrl) throw new Error(result.error || `Photo upload failed (${response.status}).`);
      setValue((current) => multiple && current.trim() ? `${current}, ${result.imageUrl}` : result.imageUrl!);
      setFileName(file.name);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Photo upload failed."); }
    finally { setBusy(false); if (input.current) input.current.value = ""; }
  }
  function drop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragging(false);
    void upload(event.dataTransfer.files[0]);
  }
  const firstImage = value.split(",")[0]?.trim() || "";
  const preview = firstImage.startsWith("/api/photos/") ? `${apiBase}${firstImage}` : firstImage;
  return <div className="span-two photo-picker">
    <div className={`photo-dropzone${dragging ? " is-dragging" : ""}`}
      onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
      onDragLeave={() => setDragging(false)} onDrop={drop}>
      <ImagePlus size={24} />
      <strong>{busy ? "Uploading photo…" : "Drag and drop a photo here"}</strong>
      <span>JPEG, PNG or WebP · up to 5 MB</span>
      <button type="button" className="admin-outline" disabled={busy} onClick={() => input.current?.click()}>Choose photo</button>
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(event) => void upload(event.target.files?.[0])} />
    </div>
    {error && <p className="admin-alert" role="alert">{error}</p>}
    {value && <div className="photo-picker-preview"><img src={preview} alt="Selected photo preview" /><span>{fileName || "Selected photo"}</span></div>}
    <label>{multiple ? "Photo paths or URLs, comma separated" : "Image path or URL"}<input name={name} value={busy ? "" : value} onChange={(event) => { setValue(event.target.value); setFileName(""); }} required /></label>
  </div>;
}
