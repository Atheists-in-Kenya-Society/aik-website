import { Fragment, useCallback, useEffect, useRef, useState } from "react";

import { api, getToken } from "../../api/client";
import MediaUploader from "../../components/MediaUploader";

type Row = Record<string, unknown>;

function cell(v: unknown): string {
  if (v === null || v === undefined) return "—";
  return typeof v === "object" ? JSON.stringify(v) : String(v);
}

export default function ChatPanel() {
  const [conversations, setConversations] = useState<Row[]>([]);
  const [meId, setMeId] = useState<number | null>(null);
  const [active, setActive] = useState("team");
  const [messages, setMessages] = useState<Row[]>([]);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const draft = drafts[active] ?? "";
  const setDraft = (v: string) => setDrafts((d) => ({ ...d, [active]: v }));
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const [replyTo, setReplyTo] = useState<Row | null>(null);
  const [forwardFor, setForwardFor] = useState<Row | null>(null);
  const [attach, setAttach] = useState<{ file?: File; url?: string; name: string } | null>(null);
  const [showUploader, setShowUploader] = useState(false);
  const [typingUser, setTypingUser] = useState("");
  const [recording, setRecording] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const wsRef = useRef<WebSocket | null>(null);
  const activeRef = useRef(active);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const typingTimer = useRef<number | undefined>(undefined);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => { activeRef.current = active; }, [active]);

  const loadConversations = useCallback(async () => {
    try {
      const r = await api.chatConversations();
      setConversations(r.conversations);
      if (r.me?.id) setMeId(r.me.id);
    } catch { /* polling retries */ }
  }, []);

  const loadMessages = useCallback(async (key: string, beforeId?: number) => {
    try {
      const r = await api.chatMessages(key, beforeId);
      setMessages((cur) => {
        if (!beforeId) return r.results;
        const seen = new Set(cur.map((m) => m.id));
        return [...r.results.filter((m) => !seen.has(m.id)), ...cur];
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load messages.");
    }
  }, []);

  useEffect(() => { void loadConversations(); }, [loadConversations]);
  useEffect(() => { void loadMessages(active); setMobileOpen(true); }, [active, loadMessages]);

  // WebSocket (single connection; re-subscribe DMs on conversation change)
  useEffect(() => {
    const token = getToken();
    if (!token) return;
    const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
    const ws = new WebSocket(`${proto}//${window.location.host}/ws/chat/?token=${encodeURIComponent(token)}`);
    wsRef.current = ws;
    ws.onopen = () => {
      if (activeRef.current.startsWith("dm:")) {
        ws.send(JSON.stringify({ type: "subscribe_dm", user_id: Number(activeRef.current.slice(3)) }));
      }
    };
    ws.onmessage = (ev) => {
      try {
        const data = JSON.parse(String(ev.data)) as { type?: string; message?: Row; id?: number; username?: string };
        if (data.type === "message" && data.message) {
          const m = data.message;
          const isTeam = m.kind === "team";
          const convKey = isTeam ? "team" : `dm:${(m.sender as Row | undefined)?.id ?? m.recipient}`;
          const mine = Number((m.sender as Row | undefined)?.id ?? -1) === meId;
          const peerId = isTeam ? null : Number(m.recipient ?? (m.sender as Row | undefined)?.id);
          const relevant = isTeam ? activeRef.current === "team" : activeRef.current === `dm:${mine ? peerId : (m.sender as Row | undefined)?.id}`;
          void convKey;
          setMessages((cur) => (relevant && !cur.some((x) => x.id === m.id) ? [...cur, m] : cur));
          void loadConversations();
        } else if (data.type === "deleted" && data.id) {
          setMessages((cur) => cur.filter((x) => x.id !== data.id));
        } else if (data.type === "typing" && data.username) {
          setTypingUser(String(data.username));
          window.clearTimeout(typingTimer.current);
          typingTimer.current = window.setTimeout(() => setTypingUser(""), 2500);
        }
      } catch { /* ignore malformed frames */ }
    };
    const poll = window.setInterval(() => { void loadMessages(activeRef.current); void loadConversations(); }, 10000);
    return () => { window.clearInterval(poll); ws.close(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (active.startsWith("dm:") && wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: "subscribe_dm", user_id: Number(active.slice(3)) }));
    }
  }, [active]);

  useEffect(() => {
    // Composer state must not leak across conversations.
    setReplyTo(null);
    setAttach(null);
    setShowUploader(false);
    setForwardFor(null);
  }, [active]);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, active]);

  async function send(ev: React.FormEvent) {
    ev.preventDefault();
    if (!draft.trim() && !attach) return;
    try {
      const saved = await api.chatSend(active, draft.trim(), attach ?? undefined, replyTo ? Number(replyTo.id) : undefined);
      setMessages((cur) => (cur.some((x) => x.id === saved.id) ? cur : [...cur, saved as unknown as Row]));
      setDraft(""); setAttach(null); setReplyTo(null); setShowUploader(false);
      void loadConversations();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send.");
    }
  }

  async function toggleRecord() {
    if (recording) {
      recorderRef.current?.stop();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (e) => { if (e.data.size) chunksRef.current.push(e.data); };
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || "audio/webm" });
        const ext = (recorder.mimeType || "audio/webm").includes("mp4") ? "m4a" : "webm";
        setAttach({ file: new File([blob], `voice-note-${new Date().toISOString().slice(11, 19).replace(/:/g, "")}.${ext}`, { type: blob.type }) , name: `Voice note.${ext}` });
        setRecording(false);
      };
      recorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      setError("Microphone access was denied — check browser permissions to record voice notes.");
    }
  }

  async function forwardTo(conversation: string) {
    if (!forwardFor) return;
    try {
      const saved = await api.forwardChatMessage(Number(forwardFor.id), conversation);
      if (conversation === active) {
        setMessages((cur) => [...cur, saved as unknown as Row]);
      }
      setNoticeMsg(`Forwarded to ${conversation === "team" ? "Team channel" : "direct message"}.`);
      setForwardFor(null);
      void loadConversations();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Forward failed.");
    }
  }

  const [noticeMsg, setNoticeMsg] = useState("");
  const filtered = conversations.filter((c) => String(c.label ?? "").toLowerCase().includes(search.toLowerCase()));
  const activeConv = conversations.find((c) => String(c.key) === active);
  const dayLabel = (iso: unknown) => {
    if (!iso) return "";
    const d = new Date(String(iso));
    const today = new Date();
    const yesterday = new Date(today.getTime() - 86400000);
    const same = (a: Date, b: Date) => a.toDateString() === b.toDateString();
    if (same(d, today)) return "Today";
    if (same(d, yesterday)) return "Yesterday";
    return d.toLocaleDateString();
  };
  const timeLabel = (iso: unknown) => (iso ? new Date(String(iso)).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "");

  return (
    <div className={`chat-layout whatsapp${mobileOpen ? " chat-open" : ""}`}>
      <div className="chat-list-panel">
        <input className="chat-search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search conversations…" aria-label="Search conversations" />
        <div className="chat-list">
          {filtered.map((c) => {
            const last = (c.last_message ?? null) as Row | null;
            const other = (c.other ?? null) as Row | null;
            const label = String(c.label ?? "Conversation");
            return (
              <button key={String(c.key)} type="button" className={active === c.key ? "chat-conv active" : "chat-conv"}
                onClick={() => { setActive(String(c.key)); setMessages([]); }}>
                <span className="chat-avatar" data-hue={label.length % 5}>
                  {c.kind === "team" ? "AIK" : label.split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase()}
                </span>
                <span className="chat-conv-main">
                  <span className="chat-conv-top"><strong>{label}</strong><small>{last ? timeLabel(last.created_at) : ""}</small></span>
                  <span className="chat-conv-preview">
                    {last ? (
                      <>{Number((last.sender as Row | undefined)?.id ?? -1) === meId ? "You: " : ""}{last.body || (last.attachment_name ? "📎 Attachment" : "…")}</>
                    ) : other ? "Say hello 👋" : "Team announcements & coordination"}
                  </span>
                </span>
                {Number(c.unread ?? 0) > 0 && <span className="staff-badge">{cell(c.unread)}</span>}
              </button>
            );
          })}
          {filtered.length === 0 && <p className="muted">No conversations match.</p>}
        </div>
      </div>

      <div className="form-card chat-pane whatsapp-pane">
        <div className="chat-pane-head">
          <button type="button" className="btn small chat-back" onClick={() => setMobileOpen(false)}>←</button>
          <span className="chat-avatar" data-hue={String(activeConv?.label ?? "").length % 5}>
            {active === "team" ? "AIK" : String(activeConv?.label ?? "?").split(/\s+/).map((w: string) => w[0]).slice(0, 2).join("").toUpperCase()}
          </span>
          <div>
            <strong>{String(activeConv?.label ?? (active === "team" ? "Team channel" : "Direct message"))}</strong>
            <small className="chat-status">{typingUser ? `${typingUser} is typing…` : active === "team" ? "All staff" : "Staff direct message"}</small>
          </div>
        </div>
        {error && <p className="error">{error}</p>}
        {noticeMsg && <p className="status">{noticeMsg}</p>}

        <div className="chat-messages" ref={scrollRef}>
          {messages.length >= 50 && (
            <button type="button" className="btn small" onClick={() => void loadMessages(active, Number(messages[0].id))}>
              ↑ Load earlier messages
            </button>
          )}
          {messages.map((m, i) => {
            const sender = (m.sender ?? {}) as Row;
            const mine = meId !== null && Number(sender.id ?? -1) === meId;
            const showDay = i === 0 || dayLabel(messages[i - 1]?.created_at) !== dayLabel(m.created_at);
            const replyData = (m.reply_to_data ?? null) as Row | null;
            const readBy = Array.isArray(m.read_by) ? (m.read_by as string[]) : [];
            const prevSender = i > 0 ? Number((((messages[i - 1].sender ?? {}) as Row).id) ?? -1) : -1;
            const sameSender = prevSender === Number(sender.id ?? -1);
            return (
              <Fragment key={String(m.id)}>
                {showDay && <div className="chat-day">{dayLabel(m.created_at)}</div>}
                <div className={mine ? "chat-msg mine" : "chat-msg theirs"}>
                  {!mine && !sameSender && <strong className="chat-sender">{cell(sender.username)}</strong>}
                  {Boolean(m.is_forwarded) && <div className="chat-forwarded">↪ Forwarded</div>}
                  {replyData && (
                    <div className="chat-quote">
                      <strong>{cell(replyData.sender_name)}</strong>
                      <span>{cell(replyData.body || replyData.attachment_name)}</span>
                    </div>
                  )}
                  <p className="chat-body">{cell(m.body)}</p>
                  <ChatAttachment msg={m} />
                  <span className="chat-meta">
                    <small>{timeLabel(m.created_at)}</small>
                    {mine && <span className={readBy.length ? "ticks read" : "ticks"}>{readBy.length ? "✓✓" : "✓"}</span>}
                  </span>
                  <span className="chat-actions">
                    <button type="button" onClick={() => setReplyTo(m)}>Reply</button>
                    <button type="button" onClick={() => setForwardFor(m)}>Forward</button>
                    {mine && <button type="button" onClick={() => void (async () => {
                      try { await api.deleteChatMessage(Number(m.id)); setMessages((cur) => cur.filter((x) => x.id !== m.id)); } catch { /* keep */ }
                    })()}>Delete</button>}
                  </span>
                </div>
              </Fragment>
            );
          })}
          {messages.length === 0 && <p className="muted">No messages yet — start the conversation.</p>}
        </div>

        {forwardFor && (
          <div className="chat-forward-panel">
            <strong>Forward to…</strong>
            {conversations.map((c) => (
              <button key={String(c.key)} type="button" className="btn small" onClick={() => void forwardTo(String(c.key))}>
                {cell(c.label)}
              </button>
            ))}
            <button type="button" className="btn small" onClick={() => setForwardFor(null)}>Cancel</button>
          </div>
        )}

        {replyTo && (
          <div className="chat-reply-bar">
            <span>Replying to <strong>{cell((replyTo.sender as Row | undefined)?.username)}</strong>: {cell((replyTo.body as string) || "attachment")}</span>
            <button type="button" className="linklike" onClick={() => setReplyTo(null)}>×</button>
          </div>
        )}
        {attach && (
          <p className="chat-attach-bar">
            📎 {attach.name}
            <button type="button" className="linklike" onClick={() => setAttach(null)}>remove</button>
          </p>
        )}
        {showUploader && (
          <MediaUploader multiple={false} accept="image/*,video/*,audio/*,.pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.csv,.zip" onReady={(r) => {
            if (r.file) setAttach({ file: r.file, name: r.file.name });
            else if (r.url) setAttach({ url: r.url, name: r.name ?? "attachment" });
          }} />
        )}

        <form onSubmit={send} className="chat-input-row">
          <button type="button" className="btn small" title="Attach image/video/audio/PDF/Word/PowerPoint"
            onClick={() => setShowUploader(!showUploader)}>📎</button>
          <button type="button" className={recording ? "btn small primary" : "btn small"} title={recording ? "Stop recording" : "Record voice note"}
            onClick={() => void toggleRecord()}>{recording ? "■ Stop" : "🎙"}</button>
          <input value={draft} onChange={(e) => {
            setDraft(e.target.value);
            if (wsRef.current?.readyState === WebSocket.OPEN) {
              wsRef.current.send(JSON.stringify({ type: "typing", conversation: active }));
            }
          }} placeholder="Type a message…" aria-label="Chat message" />
          <button type="submit" className="btn primary">Send</button>
        </form>
      </div>
    </div>
  );
}

export function ChatAttachment({ msg }: { msg: Row }) {
  const resolve = (v: unknown): string => {
    const s = String(v ?? "");
    if (!s) return "";
    if (s.startsWith("http") || s.startsWith("/")) return s;
    return `/media/${s}`;
  };
  const fileUrl = resolve(msg.attachment_file);
  const url = String(msg.attachment_url ?? "");
  let name = String(msg.attachment_name ?? "");
  const src = fileUrl || url;
  if (!name || name === "attachment") {
    name = decodeURIComponent((src.split("/").pop() ?? "").split("?")[0]) || "file";
  }
  if (!src && !name) return null;
  if (!src) return <div className="chat-attach-chip">📎 {name}</div>;
  const ext = (name.split(".").pop() ?? "").toLowerCase();
  const size = Number(msg.attachment_size ?? 0);
  const sizeLabel = size > 0 ? ` · ${size >= 1024 * 1024 ? `${(size / (1024 * 1024)).toFixed(1)} MB` : `${Math.round(size / 1024)} KB`}` : "";
  if (["mp4", "webm", "mov", "m4v"].includes(ext)) return <video src={src} controls className="chat-video" />;
  if (["mp3", "ogg", "wav", "m4a", "aac"].includes(ext)) {
    return (
      <div className="chat-attach-audio">
        <span>🎵 {name}{sizeLabel}</span>
        <audio src={src} controls className="chat-audio" />
      </div>
    );
  }
  if (["png", "jpg", "jpeg", "gif", "webp"].includes(ext)) {
    return (
      <a href={src} target="_blank" rel="noreferrer" title={name}>
        <img src={src} alt={name} className="chat-image" />
      </a>
    );
  }
  const icon = ext === "pdf" ? "📕" : ["doc", "docx"].includes(ext) ? "📘"
    : ["xls", "xlsx", "csv"].includes(ext) ? "📗"
    : ["ppt", "pptx"].includes(ext) ? "📙"
    : ext === "zip" ? "🗜" : "📄";
  const kind = ext === "pdf" ? "PDF" : ["doc", "docx"].includes(ext) ? "Word document"
    : ["xls", "xlsx", "csv"].includes(ext) ? "Spreadsheet"
    : ["ppt", "pptx"].includes(ext) ? "Presentation"
    : ext === "zip" ? "Archive" : "Document";
  return (
    <a className="chat-attach-chip" href={src} target="_blank" rel="noreferrer" download={name}>
      <span className="attach-icon" aria-hidden="true">{icon}</span>
      <span className="attach-meta">
        <strong>{name}</strong>
        <small>{kind}{sizeLabel} · Download ↓</small>
      </span>
    </a>
  );
}
