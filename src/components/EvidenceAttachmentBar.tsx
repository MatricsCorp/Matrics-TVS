import { useRef, useState } from 'react';
import { FileText, Image as ImageIcon, Paperclip, Trash2, Upload } from 'lucide-react';
import { ErpStore } from '../store/erpStore';
import { DocumentAttachment } from '../types/erp';
import { compressImageFile } from '../utils/importExportEngine';

interface EvidenceAttachmentBarProps {
  store: ErpStore;
  refDocId: string;
  category: DocumentAttachment['category'];
  title?: string;
}

const SAFE_RASTER_DATA_URL = /^data:image\/(png|jpeg|webp);base64,[a-zA-Z0-9+/=]+$/i;

export function EvidenceAttachmentBar({
  store,
  refDocId,
  category,
  title = 'Attached Photos & Evidence Documents',
}: EvidenceAttachmentBarProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [notes, setNotes] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const items = store.state.documentAttachments.filter((a) => a.refDocId === refDocId);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setUploadError(null);
    try {
      const processed = await compressImageFile(file, 960, 0.68);
      const originalKb = Math.max(1, Math.round(file.size / 1024));
      const compressionNote = processed.compressed
        ? `${notes ? `${notes} · ` : ''}Compressed ${originalKb} KB → ${processed.sizeKb} KB`
        : notes;
      const safePreview =
        processed.dataUrl &&
        processed.dataUrl.length <= 64_000 &&
        SAFE_RASTER_DATA_URL.test(processed.dataUrl)
          ? processed.dataUrl
          : undefined;
      store.addDocumentAttachment({
        refDocId,
        category,
        fileName: file.name.slice(0, 120),
        mimeType: processed.mimeType,
        sizeKb: processed.sizeKb,
        previewDataUrl: safePreview,
        notes: compressionNote.slice(0, 200),
      });
      setNotes('');
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Unable to attach file.');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <div className="border-t border-slate-200 pt-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
          <Paperclip className="w-3.5 h-3.5 text-slate-500" />
          <span>{title}</span>
          <span className="font-mono text-slate-400">({items.length})</span>
        </div>

        {!store.currentPermissions.isReadOnly && (
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional evidence caption"
              className="px-2.5 py-1 text-xs border border-slate-200 rounded-md bg-white w-44"
            />
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,.pdf"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <Upload className="w-3.5 h-3.5" />
              {uploading ? 'Attaching...' : 'Attach Photo / PDF'}
            </button>
          </div>
        )}
      </div>

      {uploadError && (
        <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-1.5">
          {uploadError}
        </div>
      )}

      {items.length === 0 ? (
        <div className="text-xs text-slate-500">
          No photos or scanned proofs attached to <span className="font-mono">{refDocId}</span> yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {items.map((att) => (
            <div
              key={att.id}
              className="border border-slate-200 rounded-md p-2.5 bg-slate-50/60 flex items-start gap-2.5"
            >
              {att.previewDataUrl && SAFE_RASTER_DATA_URL.test(att.previewDataUrl) ? (
                <img
                  src={att.previewDataUrl}
                  alt={att.fileName}
                  referrerPolicy="no-referrer"
                  className="w-12 h-12 rounded object-cover border border-slate-200 shrink-0"
                />
              ) : (
                <div className="w-12 h-12 rounded bg-white border border-slate-200 flex items-center justify-center shrink-0 text-slate-400">
                  {att.mimeType.startsWith('image/') ? (
                    <ImageIcon className="w-5 h-5" />
                  ) : (
                    <FileText className="w-5 h-5" />
                  )}
                </div>
              )}
              <div className="min-w-0 flex-1 text-xs">
                <div className="font-medium text-slate-900 truncate">{att.fileName}</div>
                <div className="text-[11px] text-slate-500 font-mono">
                  {att.sizeKb} KB · {att.date}
                </div>
                <div className="text-[11px] text-slate-600 truncate">
                  {att.notes || att.category} · {att.uploadedBy}
                </div>
              </div>
              {!store.currentPermissions.isReadOnly && (
                <button
                  type="button"
                  onClick={() => store.removeDocumentAttachment(att.id)}
                  aria-label={`Remove ${att.fileName}`}
                  className="p-1 text-slate-400 hover:text-red-600 shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
