import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Copy, ExternalLink, Eye, EyeOff, Pencil, Trash2 } from 'lucide-react';
import { api, ApiError } from '../api/client';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Layout } from '../components/Layout';
import { StrengthBadge } from '../components/StrengthMeter';
import { useToast } from '../components/Toast';
import type { EntryDetail as EntryDetailType } from '../types';

const REVEAL_SECONDS = 10;
const CLIPBOARD_CLEAR_SECONDS = 30;

function formatDate(iso: string) {
  return new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

export function EntryDetail() {
  const { id } = useParams();
  const entryId = Number(id);
  const navigate = useNavigate();
  const toast = useToast();

  const [entry, setEntry] = useState<EntryDetailType | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [revealed, setRevealed] = useState<string | null>(null);
  const [revealLeft, setRevealLeft] = useState(0);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const clipboardTimer = useRef<number | undefined>(undefined);

  useEffect(() => {
    api
      .getEntry(entryId)
      .then(setEntry)
      .catch((err) => {
        if (err instanceof ApiError && err.status === 404) setNotFound(true);
        else toast.show('Could not load this entry.', 'error');
      });
  }, [entryId, toast]);

  // Secrets are held in React state only. Hide the revealed password after a short window.
  useEffect(() => {
    if (revealed === null) return;
    setRevealLeft(REVEAL_SECONDS);
    const tick = window.setInterval(() => setRevealLeft((s) => Math.max(0, s - 1)), 1000);
    const hide = window.setTimeout(() => setRevealed(null), REVEAL_SECONDS * 1000);
    return () => {
      window.clearInterval(tick);
      window.clearTimeout(hide);
    };
  }, [revealed]);

  useEffect(() => () => window.clearTimeout(clipboardTimer.current), []);

  const fetchPassword = useCallback(async () => {
    const { password } = await api.revealPassword(entryId);
    return password;
  }, [entryId]);

  async function onReveal() {
    if (revealed !== null) return setRevealed(null);
    try {
      setRevealed(await fetchPassword());
    } catch {
      toast.show('Could not reveal the password.', 'error');
    }
  }

  async function onCopy() {
    try {
      const password = await fetchPassword();
      await navigator.clipboard.writeText(password);
      toast.show(`Password copied. Clipboard clears in ${CLIPBOARD_CLEAR_SECONDS}s.`, 'success');
      window.clearTimeout(clipboardTimer.current);
      clipboardTimer.current = window.setTimeout(() => {
        navigator.clipboard.writeText('').catch(() => undefined);
      }, CLIPBOARD_CLEAR_SECONDS * 1000);
    } catch {
      toast.show('Could not copy the password.', 'error');
    }
  }

  async function copyText(value: string, label: string) {
    try {
      await navigator.clipboard.writeText(value);
      toast.show(`${label} copied.`, 'success');
    } catch {
      toast.show(`Could not copy ${label.toLowerCase()}.`, 'error');
    }
  }

  async function onDelete() {
    setConfirmDelete(false);
    try {
      await api.deleteEntry(entryId);
      toast.show('Entry deleted.', 'success');
      navigate('/', { replace: true });
    } catch {
      toast.show('Could not delete this entry.', 'error');
    }
  }

  if (notFound) {
    return (
      <Layout>
        <div className="card p-10 text-center">
          <h1 className="text-lg font-semibold text-white">Entry not found</h1>
          <Link to="/" className="btn-secondary mt-6">Back to vault</Link>
        </div>
      </Layout>
    );
  }

  if (!entry) {
    return (
      <Layout>
        <div className="card h-64 animate-pulse" aria-hidden="true" />
      </Layout>
    );
  }

  return (
    <Layout>
      <Link to="/" className="mb-6 inline-flex items-center gap-2 text-sm text-slate-400 hover:text-slate-200">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Back to vault
      </Link>

      <div className="card overflow-hidden">
        <div className="flex flex-col gap-4 border-b border-slate-800 p-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <h1 className="truncate text-2xl font-semibold tracking-tight text-white">{entry.site_name}</h1>
            {entry.site_url && (
              <a
                href={entry.site_url}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-1 inline-flex items-center gap-1 truncate text-sm text-emerald-400 hover:text-emerald-300"
              >
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="truncate">{entry.site_url}</span>
              </a>
            )}
          </div>
          <div className="flex items-center gap-2">
            <StrengthBadge score={entry.strength} />
            <Link to={`/entries/${entry.id}/edit`} className="btn-secondary px-3 py-1.5">
              <Pencil className="h-4 w-4" aria-hidden="true" />
              Edit
            </Link>
            <button type="button" className="btn-danger px-3 py-1.5" onClick={() => setConfirmDelete(true)}>
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              Delete
            </button>
          </div>
        </div>

        <dl className="divide-y divide-slate-800">
          <div className="grid gap-2 p-6 sm:grid-cols-[9rem_1fr] sm:items-center">
            <dt className="label mb-0">Username</dt>
            <dd className="flex items-center justify-between gap-3">
              <span className="truncate text-slate-100">{entry.username || '-'}</span>
              {entry.username && (
                <button type="button" className="btn-ghost px-2 py-1" onClick={() => copyText(entry.username, 'Username')}>
                  <Copy className="h-4 w-4" aria-hidden="true" />
                  <span className="sr-only">Copy username</span>
                </button>
              )}
            </dd>
          </div>

          <div className="grid gap-2 p-6 sm:grid-cols-[9rem_1fr] sm:items-center">
            <dt className="label mb-0">Password</dt>
            <dd className="flex flex-wrap items-center justify-between gap-3">
              <span className="secret min-w-0 break-all text-base" aria-live="polite">
                {revealed !== null ? revealed : '\u2022'.repeat(16)}
              </span>
              <div className="flex items-center gap-2">
                {revealed !== null && (
                  <span className="text-xs text-slate-500">hides in {revealLeft}s</span>
                )}
                <button type="button" className="btn-secondary px-3 py-1.5" onClick={onReveal}>
                  {revealed !== null ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
                  {revealed !== null ? 'Hide' : 'Reveal'}
                </button>
                <button type="button" className="btn-secondary px-3 py-1.5" onClick={onCopy}>
                  <Copy className="h-4 w-4" aria-hidden="true" />
                  Copy
                </button>
              </div>
            </dd>
          </div>

          {entry.notes && (
            <div className="grid gap-2 p-6 sm:grid-cols-[9rem_1fr]">
              <dt className="label mb-0">Notes</dt>
             
              <dd className="white-pre-wrap text-sm text-slate-300"></dd>
            </div>
          )}
        </dl>

        <p className="border-t border-slate-800 px-6 py-3 text-xs text-slate-500">
          Updated {formatDate(entry.updated_at)} · Created {formatDate(entry.created_at)}
        </p>
      </div>

      <ConfirmDialog
        open={confirmDelete}
        title="Delete this entry?"
        message={`"${entry.site_name}" will be permanently removed from your vault. This cannot be undone.`}
        confirmLabel="Delete entry"
        onConfirm={onDelete}
        onCancel={() => setConfirmDelete(false)}
      />
    </Layout>
  );
}
