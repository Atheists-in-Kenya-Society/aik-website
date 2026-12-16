import { useRef, useState } from "react";

import { api } from "../api/client";

export interface UploadedResult {
  /** Present when uploaded straight to Cloudinary (or an external URL was given). */
  url?: string;
  publicId?: string;
  name?: string;
  /** Present when falling back to local multipart upload by the parent form. */
  file?: File;
}

interface QueueItem {
  name: string;
  progress: number;
  status: "uploading" | "done" | "error" | "local";
  detail?: string;
}

/**
 * Upload queue with progress. When Cloudinary credentials are configured on
 * the server, files go straight to Cloudinary with a signed request;
 * otherwise results are handed back as File objects for the parent form's
 * multipart submission (local Docker volume / S3-compatible storage).
 */
export default function MediaUploader({
  onReady, multiple = true, accept,
}: {
  onReady: (item: UploadedResult) => void;
  multiple?: boolean;
  accept?: string;
}) {
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);

  function setItem(name: string, patch: Partial<QueueItem>) {
    setQueue((q) => q.map((i) => (i.name === name ? { ...i, ...patch } : i)));
  }

  async function uploadOne(file: File) {
    setQueue((q) => [...q, { name: file.name, progress: 0, status: "uploading" }]);
    try {
      const sig = await api.cloudinarySignature();
      if (!sig.configured || !sig.upload_url) throw new Error("local");
      const form = new FormData();
      form.append("file", file);
      form.append("api_key", sig.api_key ?? "");
      form.append("timestamp", String(sig.timestamp ?? ""));
      form.append("signature", sig.signature ?? "");
      if (sig.folder) form.append("folder", sig.folder);
      const url = await new Promise<string>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open("POST", sig.upload_url as string);
        xhr.upload.onprogress = (e) => {
          if (e.lengthComputable) setItem(file.name, { progress: Math.round((100 * e.loaded) / e.total) });
        };
        xhr.onload = () => {
          try {
            const body = JSON.parse(xhr.responseText) as { secure_url?: string; public_id?: string };
            if (xhr.status >= 200 && xhr.status < 300 && body.secure_url) {
              resolve(body.secure_url);
              onReady({ url: body.secure_url, publicId: body.public_id, name: file.name });
            } else reject(new Error(`Cloudinary ${xhr.status}`));
          } catch { reject(new Error("Cloudinary response unreadable")); }
        };
        xhr.onerror = () => reject(new Error("network"));
        xhr.send(form);
      });
      void url;
      setItem(file.name, { progress: 100, status: "done", detail: "Cloudinary ✓" });
    } catch {
      // Local fallback: parent form uploads the File with its own submit.
      onReady({ file });
      setItem(file.name, { progress: 100, status: "local", detail: "Will upload with the form (local storage) ✓" });
    }
  }

  return (
    <div className="uploader">
      <label className="uploader-label">
        <input
          ref={inputRef}
          type="file"
          accept={accept}
          multiple={multiple}
          hidden
          onChange={(e) => {
            const files = Array.from(e.target.files ?? []);
            files.forEach((f) => void uploadOne(f));
            e.target.value = "";
          }}
        />
        <span className="uploader-drop">＋ Add pictures / videos / files<br /><small>Images, video, audio, PDF, Word (.doc/.docx) and PowerPoint (.ppt/.pptx) welcome. Uploads show live progress and go to Cloudinary when configured, otherwise they are stored with the form on AIK storage — PDFs and Office documents download, audio/video stream inline.</small></span>
      </label>
      {queue.length > 0 && (
        <ul className="uploader-list">
          {queue.map((i) => (
            <li key={i.name}>
              <span>{i.name}</span>
              <span className="progress uploader-progress"><span style={{ width: `${i.progress}%` }} /></span>
              <small className="muted">{i.detail ?? `${i.progress}%`}</small>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
