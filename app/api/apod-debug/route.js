import { diagnoseApod } from '../../lib/apod';

// Diagnostic only: shows, stage by stage, what NASA returned and whether the
// archive is reachable. Returns no secrets (env vars are reported as true/false).
// Open /api/apod-debug  (add ?save=1 to also write today's APOD to the archive).
// Delete this folder once APOD is confirmed working if you don't want it public.
export const dynamic = 'force-dynamic';

export async function GET(request) {
  const save = new URL(request.url).searchParams.get('save') === '1';
  const report = await diagnoseApod({ save });
  return Response.json(report, { headers: { 'Cache-Control': 'no-store' } });
}
