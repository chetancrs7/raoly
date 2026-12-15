'use client';

import { useGetStatus } from '@pm/api-client';
import type { HealthCheck, JobStatus, SystemStatus } from '@pm/shared';
import { formatDistanceToNow, parseISO } from 'date-fns';
import { CircleAlert, CircleCheck, CircleX, RefreshCw } from 'lucide-react';
import type { ReactNode } from 'react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { getErrorMessage } from '@/lib/api-error';
import { cn } from '@/lib/utils';

const CARD = 'flex flex-col gap-3 rounded-card border border-border bg-surface p-5';

/**
 * Settings → System status (the design has no such screen: built in the
 * Settings cards' tokens). One GET /status; Refresh fetches it again.
 */
export function StatusView() {
  const status = useGetStatus();

  if (status.isPending) {
    return (
      <div className="flex flex-col gap-4" aria-busy aria-label="Loading system status">
        <Skeleton className="h-[84px] rounded-card" />
        <Skeleton className="h-[132px] rounded-card" />
        <Skeleton className="h-[300px] rounded-card" />
        <Skeleton className="h-[148px] rounded-card" />
      </div>
    );
  }
  if (status.isError && !status.data) {
    return (
      <section role="alert" className={cn(CARD, 'flex-row flex-wrap items-center')}>
        <p className="min-w-0 flex-1 text-[13px] text-ink-muted">
          Couldn’t fetch the status: the API may be unreachable. {getErrorMessage(status.error)}
        </p>
        <Button
          variant="secondary"
          size="sm"
          disabled={status.isRefetching}
          onClick={() => void status.refetch()}
        >
          {status.isRefetching ? 'Retrying…' : 'Retry'}
        </Button>
      </section>
    );
  }

  const data = status.data;
  return (
    <div className="flex flex-col gap-4">
      <Overall data={data} refreshing={status.isFetching} onRefresh={() => void status.refetch()} />
      <Services checks={data.health.checks} />
      <Jobs jobs={data.jobs} readable={data.health.checks.redis.ok} />
      <Integrations integrations={data.integrations} />
      <Ai ai={data.ai} />
      <Logs />
    </div>
  );
}

const OVERALL = {
  ok: {
    title: 'All systems operational',
    Icon: CircleCheck,
    tone: 'text-mint',
    tint: 'bg-mint-tint',
  },
  degraded: {
    title: 'Degraded: a service isn’t answering',
    Icon: CircleAlert,
    tone: 'text-butter',
    tint: 'bg-butter-tint',
  },
  down: {
    title: 'Down: Postgres and Redis aren’t answering',
    Icon: CircleX,
    tone: 'text-coral',
    tint: 'bg-coral-tint',
  },
} as const;

function Overall({
  data,
  refreshing,
  onRefresh,
}: {
  data: SystemStatus;
  refreshing: boolean;
  onRefresh: () => void;
}) {
  const o = OVERALL[data.health.status];
  return (
    <section aria-labelledby="status-overall" className={cn(CARD, 'flex-row items-center gap-4')}>
      <span
        aria-hidden
        className={cn('flex size-11 shrink-0 items-center justify-center rounded-[12px]', o.tint)}
      >
        <o.Icon className={cn('size-5', o.tone)} strokeWidth={1.8} />
      </span>
      <div className="min-w-0 flex-1" aria-live="polite">
        <h2 id="status-overall" className="font-display text-base font-medium">
          {o.title}
        </h2>
        <p className="text-xs text-ink-muted">
          Up {formatUptime(data.app.uptimeSeconds)} · version {data.app.version} · Node{' '}
          {data.app.nodeVersion}
        </p>
      </div>
      <Button variant="secondary" size="sm" onClick={onRefresh} disabled={refreshing}>
        <RefreshCw className={cn(refreshing && 'animate-spin')} strokeWidth={1.6} aria-hidden />
        {refreshing ? 'Refreshing…' : 'Refresh'}
      </Button>
    </section>
  );
}

function Card({
  id,
  title,
  description,
  children,
}: {
  id: string;
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className={CARD}>
      <div>
        <h2 id={id} className="font-display text-base font-medium">
          {title}
        </h2>
        {description ? <p className="mt-1 text-[13px] text-ink-muted">{description}</p> : null}
      </div>
      {children}
    </section>
  );
}

/** Label on the left, value on the right; rows divided by hairlines. */
function Rows({ children }: { children: ReactNode }) {
  return <ul className="flex flex-col divide-y divide-border">{children}</ul>;
}

function Row({
  label,
  detail,
  children,
}: {
  label: ReactNode;
  detail?: ReactNode;
  children: ReactNode;
}) {
  return (
    <li className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
      <div className="min-w-0 flex-1">
        <div className="text-sm">{label}</div>
        {detail ? <div className="mt-0.5 text-xs text-ink-muted">{detail}</div> : null}
      </div>
      {children}
    </li>
  );
}

function Services({ checks }: { checks: SystemStatus['health']['checks'] }) {
  return (
    <Card id="status-services" title="Services" description="Probed now, 2 seconds at most each.">
      <Rows>
        <ServiceRow label="PostgreSQL" check={checks.database} />
        <ServiceRow label="Redis" check={checks.redis} />
      </Rows>
    </Card>
  );
}

function ServiceRow({ label, check }: { label: string; check: HealthCheck }) {
  return (
    <Row label={label} detail={check.ok ? null : check.error}>
      {check.ok ? (
        <Badge variant="mint">OK · {check.latencyMs} ms</Badge>
      ) : (
        <Badge variant="coral">Down</Badge>
      )}
    </Row>
  );
}

/** `readable`: Redis answers. The history lives there; without it, nothing is known. */
function Jobs({ jobs, readable }: { jobs: JobStatus[]; readable: boolean }) {
  return (
    <Card
      id="status-jobs"
      title="Background jobs"
      description="The latest finished run of each queue, from the history BullMQ keeps."
    >
      <Rows>
        {jobs.map((job) => (
          <JobRow key={job.name} job={job} readable={readable} />
        ))}
      </Rows>
    </Card>
  );
}

function JobLabel({ job }: { job: JobStatus }) {
  return (
    <>
      {job.label} <span className="font-mono text-xs text-ink-faint">{job.name}</span>
    </>
  );
}

function ago(iso: string): string {
  return formatDistanceToNow(parseISO(iso), { addSuffix: true });
}

function JobRow({ job, readable }: { job: JobStatus; readable: boolean }) {
  const { lastSuccess: ok, lastFailure: bad } = job;
  if (!readable) {
    return (
      <Row label={<JobLabel job={job} />} detail="Can’t read its history while Redis is down.">
        <Badge variant="outline">Unknown</Badge>
      </Row>
    );
  }
  // Failing = the newest finished run is a failure.
  const failing = bad !== null && (ok === null || parseISO(bad.at) > parseISO(ok.at));

  return (
    <Row
      label={<JobLabel job={job} />}
      detail={
        ok || bad ? (
          <>
            {ok ? <span className="block">Last success {ago(ok.at)}</span> : null}
            {bad ? (
              <span className={cn('block', failing && 'text-coral')}>
                Last failure {ago(bad.at)}: {bad.error}
              </span>
            ) : null}
          </>
        ) : (
          'Nothing in its history yet: it hasn’t run, or had nothing to do.'
        )
      }
    >
      {failing ? (
        <Badge variant="coral">Failing</Badge>
      ) : ok ? (
        <Badge variant="mint">Healthy</Badge>
      ) : (
        <Badge variant="outline">No runs yet</Badge>
      )}
    </Row>
  );
}

function Integrations({ integrations }: { integrations: SystemStatus['integrations'] }) {
  const { google, github } = integrations;
  return (
    <Card id="status-integrations" title="Integrations">
      <Rows>
        <Row
          label="Google"
          detail={
            google.connected
              ? `${google.email ?? ''} · ${String(google.scopes.length)} ${google.scopes.length === 1 ? 'scope' : 'scopes'} granted`
              : null
          }
        >
          <ConnectedBadge connected={google.connected} />
        </Row>
        <Row
          label="GitHub"
          detail={github.connected && github.username ? `@${github.username}` : null}
        >
          <ConnectedBadge connected={github.connected} />
        </Row>
      </Rows>
    </Card>
  );
}

function ConnectedBadge({ connected }: { connected: boolean }) {
  return connected ? (
    <Badge variant="mint">Connected</Badge>
  ) : (
    <Badge variant="outline">Not connected</Badge>
  );
}

function Ai({ ai }: { ai: SystemStatus['ai'] }) {
  return (
    <Card id="status-ai" title="AI">
      <Rows>
        <Row label="Status" detail={ai.enabled ? null : ai.reason}>
          {ai.enabled ? <Badge variant="mint">On</Badge> : <Badge variant="outline">Off</Badge>}
        </Row>
        <Row label="Provider">
          <span className="text-sm text-ink-soft">
            {ai.provider === 'vllm' ? 'vLLM' : 'Google Gemini'}
          </span>
        </Row>
        {ai.model ? (
          <Row label="Model">
            <span className="font-mono text-xs text-ink-soft">{ai.model}</span>
          </Row>
        ) : null}
      </Rows>
    </Card>
  );
}

function Logs() {
  return (
    <Card
      id="status-logs"
      title="Logs"
      description="On the server, from the app’s folder (/opt/pm-platform):"
    >
      <pre className="overflow-x-auto rounded-inner bg-raised px-3 py-2 font-mono text-xs text-ink-soft">
        docker compose --env-file secrets.env -f docker-compose.prod.yml logs -f api
      </pre>
      <p className="text-[13px] text-ink-muted">
        Uptime alerts and log recipes are in the README, under Production deployment →
        Observability.
      </p>
    </Card>
  );
}

function formatUptime(seconds: number): string {
  if (seconds < 60) return `${String(seconds)}s`;
  const days = Math.floor(seconds / 86_400);
  const hours = Math.floor((seconds % 86_400) / 3_600);
  const minutes = Math.floor((seconds % 3_600) / 60);
  if (days > 0) return `${String(days)}d ${String(hours)}h`;
  if (hours > 0) return `${String(hours)}h ${String(minutes)}m`;
  return `${String(minutes)}m`;
}
