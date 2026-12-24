import { ChangeEvent, useRef, useState } from 'react';
import { Upload } from 'lucide-react';
import { LIMITS } from '../types/lulab';
import { processAvatarFile } from '../lib/avatarUpload';
import { InputField, UserAvatar } from './ui/Primitives';

interface AvatarPickerProps {
  displayName: string;
  value: string;
  busy?: boolean;
  onChange: (nextUrl: string) => void | Promise<void>;
  onError?: (message: string) => void;
  /** When true, clicking a preset, uploading a file, or clicking Remove fires onChange immediately without needing a separate Save button */
  immediate?: boolean;
}

export function buildMonogramPresets(displayName: string) {
  const initials =
    (displayName || 'G')
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() || '')
      .join('')
      .replace(/[^A-Z0-9]/g, '') || 'G';

  const makeSvgAvatar = (bgHex: string, fgHex: string) =>
    `data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 80 80'%3E%3Crect width='80' height='80' fill='${encodeURIComponent(bgHex)}'/%3E%3Ctext x='50%25' y='54%25' dominant-baseline='central' text-anchor='middle' fill='${encodeURIComponent(fgHex)}' font-family='Helvetica Neue,Arial,sans-serif' font-weight='300' font-size='32'%3E${initials}%3C/text%3E%3C/svg%3E`;

  return {
    initials,
    presets: [
      { label: 'Electric blue', bg: '#0066FF', fg: '#FFFFFF', url: makeSvgAvatar('#0066FF', '#FFFFFF') },
      { label: 'Midnight', bg: '#0F172A', fg: '#FFFFFF', url: makeSvgAvatar('#0F172A', '#FFFFFF') },
      { label: 'Soft blue', bg: '#E6F0FF', fg: '#0066FF', url: makeSvgAvatar('#E6F0FF', '#0066FF') },
      { label: 'Slate', bg: '#475569', fg: '#FFFFFF', url: makeSvgAvatar('#475569', '#FFFFFF') },
    ],
  };
}

export function AvatarPicker({
  displayName,
  value,
  busy = false,
  onChange,
  onError,
}: AvatarPickerProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [processingFile, setProcessingFile] = useState(false);
  const [urlDraft, setUrlDraft] = useState(
    value.startsWith('data:image/') ? '' : value,
  );
  const [showUrlInput, setShowUrlInput] = useState(false);

  const { initials, presets } = buildMonogramPresets(displayName);

  const handleFileSelected = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setProcessingFile(true);
    try {
      const compressed = await processAvatarFile(file);
      setUrlDraft('');
      await onChange(compressed);
    } catch (err) {
      onError?.(err instanceof Error ? err.message : 'Could not process image.');
    } finally {
      setProcessingFile(false);
    }
  };

  const disabled = busy || processingFile;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-4">
        <UserAvatar src={value} name={displayName} size="lg" />
        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={(e) => void handleFileSelected(e)}
            className="sr-only"
          />
          <button
            type="button"
            disabled={disabled}
            onClick={() => fileInputRef.current?.click()}
            className="min-h-[40px] px-4 py-2 rounded-lg text-xs font-medium bg-[#0066FF] hover:bg-[#0052CC] dark:bg-[#0066FF] dark:hover:bg-[#2E8BFF] text-white inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50"
          >
            <Upload className="w-3.5 h-3.5" />
            {processingFile ? 'Preparing photo...' : 'Upload photo'}
          </button>

          <button
            type="button"
            disabled={disabled}
            onClick={() => setShowUrlInput((prev) => !prev)}
            className="min-h-[40px] px-3.5 py-2 rounded-lg text-xs font-normal border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-white dark:hover:bg-white/5 transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50"
          >
            {showUrlInput ? 'Hide URL' : 'Use image URL'}
          </button>

          {value && (
            <button
              type="button"
              disabled={disabled}
              onClick={() => {
                setUrlDraft('');
                void onChange('');
              }}
              className="min-h-[40px] px-3.5 py-2 rounded-lg text-xs font-normal text-slate-600 dark:text-slate-400 hover:text-rose-700 dark:hover:text-rose-400 transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50"
            >
              Remove
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <span className="text-xs font-normal text-slate-600 dark:text-slate-400">
          Or pick a monogram
        </span>
        <div className="flex items-center gap-2">
          {presets.map((preset) => {
            const isActive = value === preset.url;
            return (
              <button
                key={preset.label}
                type="button"
                disabled={disabled}
                onClick={() => {
                  setUrlDraft('');
                  void onChange(preset.url);
                }}
                aria-label={`Use ${preset.label} monogram avatar`}
                className={`w-9 h-9 rounded-full flex items-center justify-center text-xs font-light cursor-pointer transition-transform hover:scale-105 disabled:opacity-50 ${
                  isActive
                    ? 'ring-2 ring-offset-2 ring-[#0066FF] dark:ring-offset-[#0B0E14]'
                    : ''
                }`}
                style={{ backgroundColor: preset.bg, color: preset.fg }}
              >
                {initials}
              </button>
            );
          })}
        </div>
      </div>

      {showUrlInput && (
        <div className="flex flex-col sm:flex-row sm:items-end gap-2 pt-1">
          <div className="flex-1">
            <InputField
              id="avatar-url-input"
              label="Image URL"
              type="url"
              maxLength={LIMITS.AVATAR_URL_MAX}
              placeholder="https://example.com/photo.jpg"
              value={urlDraft}
              onChange={(e) => setUrlDraft(e.target.value)}
            />
          </div>
          <button
            type="button"
            disabled={disabled || !urlDraft.trim()}
            onClick={() => void onChange(urlDraft)}
            className="min-h-[42px] px-4 py-2 rounded-lg text-xs font-medium bg-slate-900 dark:bg-[#0066FF] text-white hover:bg-slate-800 dark:hover:bg-[#2E8BFF] cursor-pointer whitespace-nowrap disabled:opacity-50"
          >
            Apply URL
          </button>
        </div>
      )}
    </div>
  );
}
