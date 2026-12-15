import { Hourglass, ImageOff } from 'lucide-react'
import { api } from '../api'
import { useAsync } from '../lib/hooks'
import { DATA_GAPS } from '../content/project'
import { StatusPill } from '../components/ui/primitives'

export default function AccuracyPage() {
  const rows = useAsync('accuracy', () => api.getAccuracy())
  const reported = rows.data?.filter((r) => r.status === 'reported').length ?? 0

  return (
    <div className="space-y-6">
      <section className="panel flex items-start gap-4 border-l-[3px] border-l-info p-5">
        <Hourglass aria-hidden className="mt-1 size-6 shrink-0 text-info" />
        <div className="space-y-1.5">
          <h2 className="font-display text-[24px] font-semibold text-fg">Pending evaluation</h2>
          <p className="max-w-[78ch] text-[15px] leading-relaxed text-fg-2">
            No accuracy numbers are shown yet, because none have been measured. Each module will be tested on held-out public data,
            by day and by night, and its results will appear here with the size of the test set.{' '}
            {rows.data ? `${reported} of ${rows.data.length} evaluations reported.` : null}
          </p>
        </div>
      </section>

      <section aria-labelledby="plan-h" className="panel overflow-hidden">
        <div className="px-5 pt-4 pb-3">
          <h2 id="plan-h" className="panel-title">
            Evaluation plan
          </h2>
          <p className="mt-0.5 text-[13px] text-fg-2">Targets come from the project requirements. Empty cells stay empty until a test is run.</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1000px] border-collapse text-left text-[14px]">
            <thead>
              <tr className="border-y border-line bg-ink-2 text-[12.5px] text-fg-2">
                <th scope="col" className="px-5 py-2.5 font-semibold">Module</th>
                <th scope="col" className="px-3 py-2.5 font-semibold">Test data</th>
                <th scope="col" className="px-3 py-2.5 font-semibold">Metric</th>
                <th scope="col" className="px-3 py-2.5 font-semibold">Target</th>
                <th scope="col" className="px-3 py-2.5 font-semibold">Day</th>
                <th scope="col" className="px-3 py-2.5 font-semibold">Night</th>
                <th scope="col" className="px-3 py-2.5 font-semibold whitespace-nowrap">Test set</th>
                <th scope="col" className="px-5 py-2.5 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.loading && !rows.data ? (
                <tr>
                  <td colSpan={8} className="px-5 py-5 text-fg-2">
                    Loading…
                  </td>
                </tr>
              ) : null}
              {rows.data?.map((r) => (
                <tr key={`${r.module}-${r.name}`} className="border-b border-line align-top last:border-0">
                  <td className="px-5 py-3">
                    <span className="mr-2 font-mono text-[12.5px] text-fg-3">{r.module}</span>
                    <span className="font-semibold text-fg">{r.name}</span>
                  </td>
                  <td className="px-3 py-3 text-fg-2">{r.dataset}</td>
                  <td className="px-3 py-3 text-fg-2">{r.metric}</td>
                  <td className="px-3 py-3 text-fg">{r.target}</td>
                  <td className="px-3 py-3 whitespace-nowrap text-fg-3">{r.day ?? 'Not measured'}</td>
                  <td className="px-3 py-3 whitespace-nowrap text-fg-3">{r.night ?? 'Not measured'}</td>
                  <td className="px-3 py-3 whitespace-nowrap text-fg-3">{r.test_set_size ?? 'Not set'}</td>
                  <td className="px-5 py-3">
                    <StatusPill tone={r.status === 'reported' ? 'safe' : 'info'} className="!py-0 text-[11.5px]">
                      {r.status === 'reported' ? 'Reported' : 'Pending evaluation'}
                    </StatusPill>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section aria-labelledby="gaps-h" className="panel p-5">
        <h2 id="gaps-h" className="panel-title">
          Known gaps
        </h2>
        <p className="mt-2 max-w-[86ch] text-[14.5px] leading-relaxed text-fg-2">{DATA_GAPS}</p>
      </section>

      <section aria-labelledby="fail-h" className="space-y-3">
        <div>
          <h2 id="fail-h" className="panel-title">
            Failure gallery
          </h2>
          <p className="mt-0.5 text-[13.5px] text-fg-2">
            Where the system gets it wrong, shown next to what it should have said. Added after the evaluation, from the public test sets.
          </p>
        </div>
        <ul className="grid grid-cols-3 gap-4 2xl:grid-cols-4">
          {Array.from({ length: 6 }, (_, i) => (
            <li key={i} className="hatch-faint flex aspect-video flex-col items-center justify-center gap-2 rounded-[10px] border border-dashed border-line-strong text-center">
              <ImageOff aria-hidden className="size-6 text-fg-3" />
              <span className="text-[13px] text-fg-3">Failure case {i + 1}: added after evaluation</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
