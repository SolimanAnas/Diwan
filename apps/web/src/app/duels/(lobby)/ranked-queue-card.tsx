'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { RankBadge } from '@/components/rank-badge';
import { Button } from '@/components/ui/button';
import { MODE_LABELS, type DuelMode } from '@/lib/duels/shared';
import { formatInteger } from '@/lib/format';

type QueueResponse =
  | { status: 'idle' | 'cancelled' | 'expired' }
  | {
      status: 'waiting';
      mode: DuelMode;
      rating: number;
      waitSeconds: number;
      currentRange: number;
      expiresAt: string;
    }
  | {
      status: 'matched';
      duelId: string;
      mode: DuelMode;
      rating: number;
    };

export function RankedQueueCard({ initialRating }: { initialRating: number }) {
  const router = useRouter();
  const [mode, setMode] = useState<DuelMode>('last_letter');
  const [queue, setQueue] = useState<QueueResponse>({ status: 'idle' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Reconnect check on mount: resume waiting or redirect if already matched.
  useEffect(() => {
    let active = true;
    fetch('/api/duels/queue', { cache: 'no-store' })
      .then((res) => (res.ok ? (res.json() as Promise<QueueResponse>) : null))
      .then((data) => {
        if (!active || !data) return;
        if (data.status === 'matched') {
          setQueue(data);
          router.push(`/duels/${data.duelId}`);
        } else if (data.status === 'waiting') {
          setMode(data.mode);
          setQueue(data);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [router]);

  // Poll every 2s while waiting in queue (also acts as heartbeat).
  useEffect(() => {
    if (queue.status !== 'waiting') return;
    let cancelled = false;
    const timer = setInterval(async () => {
      try {
        const res = await fetch('/api/duels/queue', { cache: 'no-store' });
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as QueueResponse;
        if (cancelled) return;
        setQueue(data);
        if (data.status === 'matched') {
          router.push(`/duels/${data.duelId}`);
        }
      } catch {
        // Ignore transient network errors; next poll will retry or expire cleanly.
      }
    }, 2000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [queue.status, router]);

  async function startSearch() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/duels/queue', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode }),
      });
      const data = (await res.json()) as QueueResponse & { error?: string };
      if (!res.ok) {
        setError(data.error ?? 'تعذّر الانضمام إلى قائمة الانتظار.');
        return;
      }
      setQueue(data);
      if (data.status === 'matched') {
        router.push(`/duels/${data.duelId}`);
      }
    } catch {
      setError('تعذّر الاتصال بالخادم.');
    } finally {
      setBusy(false);
    }
  }

  async function cancelSearch() {
    setBusy(true);
    setError(null);
    try {
      await fetch('/api/duels/queue', { method: 'DELETE' });
      setQueue({ status: 'cancelled' });
    } catch {
      setError('تعذّر إلغاء البحث.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      aria-labelledby="ranked-queue-heading"
      className="manuscript-frame p-5 sm:p-6"
      data-testid="ranked-queue-card"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="ranked-queue-heading" className="font-verse text-2xl font-bold">
            المنافسة المُصنّفة
          </h2>
          <p className="mt-1 text-sm text-ink-soft">
            تواجه خصمًا مقاربًا لك في التصنيف (±١٥٠ نقطة، ويتّسع النطاق إلى ±٤٠٠ خلال ٣٠ ثانية).
          </p>
        </div>
        <RankBadge rating={initialRating} showRating size="md" />
      </div>

      {queue.status === 'waiting' ? (
        <div className="mt-5 space-y-4 rounded-(--radius-control) border border-gilt/40 bg-paper/75 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 font-medium text-ink">
              <span aria-hidden="true" className="size-2 animate-pulse rounded-full bg-rubric" />
              <span>جارٍ البحث عن خصم ({MODE_LABELS[queue.mode]})…</span>
            </span>
            <span className="text-xs text-ink-soft tabular-nums">
              {formatInteger(queue.waitSeconds)} ث · نطاق ±{formatInteger(queue.currentRange)}
            </span>
          </div>
          <Button variant="secondary" onClick={cancelSearch} disabled={busy}>
            إلغاء البحث
          </Button>
        </div>
      ) : queue.status === 'matched' ? (
        <div className="mt-5 rounded-(--radius-control) border border-success/50 bg-success/10 p-4 text-sm font-medium text-ink">
          تم العثور على خصم! جارٍ نقلك إلى ساحة السجال…
        </div>
      ) : (
        <div className="mt-5 space-y-4">
          <div className="flex flex-wrap gap-2" role="group" aria-label="نمط السجال المصنف">
            {(['last_letter', 'same_letter'] as const).map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => setMode(option)}
                aria-pressed={mode === option}
                className={`min-h-10 cursor-pointer rounded-full border px-4 text-sm font-medium transition-colors ${
                  mode === option
                    ? 'border-action bg-action text-on-action'
                    : 'border-line bg-surface text-ink-soft hover:border-ink-soft hover:text-ink'
                }`}
              >
                {MODE_LABELS[option]}
              </button>
            ))}
          </div>

          {queue.status === 'expired' ? (
            <p className="text-sm text-ink-soft">
              انتهت مهلة الانتظار دون العثور على خصم متاح الآن. يمكنك المحاولة مجددًا.
            </p>
          ) : null}

          <div className="flex flex-wrap items-center gap-3">
            <Button onClick={startSearch} disabled={busy}>
              {busy ? 'جارٍ البحث…' : 'ابحث عن خصم مُصنّف'}
            </Button>
          </div>
        </div>
      )}

      {error ? (
        <p role="alert" className="mt-3 text-sm text-danger">
          {error}
        </p>
      ) : null}
    </section>
  );
}
