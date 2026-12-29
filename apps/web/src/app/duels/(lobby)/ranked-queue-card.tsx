'use client';

import { unlockDuelSound } from '@/lib/duels/duel-sound-unlock';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { DuelIcon } from '@/components/duel-icon';
import { RankBadge } from '@/components/rank-badge';
import { SegmentedControl } from '@/components/segmented-control';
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

  // One heartbeat at a time while deliberately searching. Four seconds is
  // comfortably below the server's 25s stale-heartbeat limit.
  useEffect(() => {
    if (queue.status !== 'waiting') return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    const controller = new AbortController();
    async function poll() {
      let waiting = true;
      try {
        const res = await fetch('/api/duels/queue', {
          cache: 'no-store',
          signal: controller.signal,
        });
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as QueueResponse;
        if (cancelled) return;
        waiting = data.status === 'waiting';
        setQueue(data);
        if (data.status === 'matched') {
          router.push(`/duels/${data.duelId}`);
        }
      } catch {
        // Ignore transient network errors; next poll will retry or expire cleanly.
      } finally {
        if (!cancelled && waiting) timer = setTimeout(() => void poll(), 4000);
      }
    }
    timer = setTimeout(() => void poll(), 4000);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      controller.abort();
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
      className="manuscript-frame p-4 sm:p-6"
      data-testid="ranked-queue-card"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <DuelIcon name="ranked-duel" className="size-20 sm:size-24" />
        <div className="min-w-0 flex-1">
          <h3 id="ranked-queue-heading" className="font-brand text-xl font-bold sm:text-2xl">
            المنافسة المُصنّفة
          </h3>
          <p className="mt-0.5 text-sm text-ink-soft">
            تواجه خصمًا مقاربًا لك في التصنيف (±١٥٠ نقطة، ويتّسع إلى ±٤٠٠ خلال ٣٠ ثانية).
          </p>
        </div>
        <RankBadge rating={initialRating} showRating dot size="md" />
      </div>

      <div className="mt-3 flex flex-wrap gap-1.5 text-xs text-ink-soft">
        <span className="rounded-full border border-line bg-paper px-2.5 py-0.5 tabular-nums">
          ٦٠ ث لكل دور
        </span>
        <span className="rounded-full border border-line bg-paper px-2.5 py-0.5 tabular-nums">
          ٣ أخطاء
        </span>
        <span className="rounded-full border border-line bg-paper px-2.5 py-0.5">
          يؤثر في تصنيف الموسم
        </span>
      </div>

      {queue.status === 'waiting' ? (
        <div className="mt-4 space-y-3.5 rounded-(--radius-control) border border-gilt/40 bg-paper/80 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 font-medium text-ink">
              <span aria-hidden="true" className="relative grid size-3 place-items-center">
                <span className="absolute size-3 animate-ping rounded-full bg-rubric/40 motion-reduce:animate-none" />
                <span className="size-2 rounded-full bg-rubric" />
              </span>
              <span>جارٍ البحث عن خصم ({MODE_LABELS[queue.mode]})…</span>
            </span>
            <span className="rounded-full border border-line bg-surface px-2.5 py-0.5 text-xs text-ink-soft tabular-nums">
              {formatInteger(queue.waitSeconds)} ث · ±{formatInteger(queue.currentRange)}
            </span>
          </div>
          <Button
            variant="secondary"
            onClick={cancelSearch}
            disabled={busy}
            className="w-full sm:w-auto"
          >
            إلغاء البحث
          </Button>
        </div>
      ) : queue.status === 'matched' ? (
        <div className="mt-4 rounded-(--radius-control) border border-success/50 bg-success/10 p-4 text-sm font-medium text-ink">
          تم العثور على خصم! جارٍ نقلك إلى ساحة السجال…
        </div>
      ) : (
        <div className="mt-4 space-y-3.5">
          <SegmentedControl
            label="نمط السجال المصنف"
            value={mode}
            onChange={setMode}
            options={(['last_letter', 'same_letter'] as const).map((value) => ({
              value,
              label: MODE_LABELS[value],
            }))}
          />

          {queue.status === 'expired' ? (
            <p className="text-sm text-ink-soft">
              انتهت مهلة الانتظار دون العثور على خصم متاح الآن. يمكنك المحاولة مجددًا.
            </p>
          ) : null}

          <Button
            onClick={() => {
              unlockDuelSound();
              startSearch();
            }}
            disabled={busy}
            className="min-h-12 w-full"
          >
            {busy ? 'جارٍ البحث…' : 'ابحث عن خصم مُصنّف'}
          </Button>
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
