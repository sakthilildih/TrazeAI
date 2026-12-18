import { Keyboard, Server } from 'lucide-react'
import { api, IS_MOCK } from '../api'
import { API_URL, APP_VERSION, OSRM_URL } from '../api/config'
import { LEGAL_BASIS, MODULES, NOT_AFFILIATED, OUTCOME_LABEL } from '../content/project'
import { CLIPS } from '../lib/clips'
import { useAsync } from '../lib/hooks'
import { CostComparison, DataCredits, PriorWorkDisclosure, SourceList } from '../components/content/ProjectContent'
import { Kbd, ProvenanceBadge } from '../components/ui/primitives'

function Block({ id, title, children, lead }: { id: string; title: string; lead?: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className="panel p-6">
      <h2 id={id} className="font-display text-[22px] font-semibold text-fg">
        {title}
      </h2>
      {lead ? <p className="mt-1 max-w-[78ch] text-[14.5px] leading-relaxed text-fg-2">{lead}</p> : null}
      <div className="mt-4">{children}</div>
    </section>
  )
}

export default function AboutPage() {
  const health = useAsync('health', () => api.health())
  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
      <div className="min-w-0 space-y-5">
        <Block
          id="what-h"
          title="What TRAZEAI is"
          lead="Software for district police control rooms that watches ordinary CCTV for the risks that kill two-wheeler riders and pedestrians. A person reviews every violation before any fine. Built for the CoERS IIT Madras Road Safety Hackathon 2027, Theme 02, with a crash-response bridge to Theme 03."
        >
          <ul className="grid gap-x-6 gap-y-3 md:grid-cols-2">
            {MODULES.map((m) => (
              <li key={m.code} className="flex gap-3">
                <span className="w-7 shrink-0 font-mono text-[13px] text-fg-3">{m.code}</span>
                <span>
                  <span className="block text-[14.5px] font-semibold text-fg">{m.name}</span>
                  <span className="block text-[13.5px] leading-snug text-fg-2">{m.body}</span>
                  <span className="mt-0.5 block text-[12.5px] text-fg-3">{OUTCOME_LABEL[m.outcome]}</span>
                </span>
              </li>
            ))}
          </ul>
        </Block>

        <Block id="prior-h" title="Prior work">
          <PriorWorkDisclosure />
          <p className="mt-4 text-[14px] text-fg-2">{NOT_AFFILIATED}</p>
        </Block>

        <Block id="data-h" title="Data credits" lead="Public datasets for training and evaluation. Nothing in this demo was trained or tested yet; see Accuracy.">
          <DataCredits compact />
        </Block>

        <Block id="cost-h" title="Cost">
          <CostComparison />
        </Block>

        <Block id="src-h" title="Sources">
          <SourceList />
        </Block>
      </div>

      <aside className="space-y-5">
        <section aria-labelledby="build-h" className="panel p-5">
          <h2 id="build-h" className="panel-title flex items-center gap-2">
            <Server aria-hidden className="size-4 text-fg-2" />
            This build
          </h2>
          <dl className="mt-3 space-y-2 text-[13.5px]">
            <div className="flex justify-between gap-3">
              <dt className="text-fg-2">Dashboard version</dt>
              <dd className="font-mono text-fg">{APP_VERSION}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-fg-2">Data</dt>
              <dd className="text-fg">{IS_MOCK ? <ProvenanceBadge kind="demo" size="sm" /> : 'Live API'}</dd>
            </div>
            {!IS_MOCK ? (
              <div className="flex justify-between gap-3">
                <dt className="text-fg-2">API</dt>
                <dd className="truncate font-mono text-[12.5px] text-fg">{API_URL}</dd>
              </div>
            ) : null}
            <div className="flex justify-between gap-3">
              <dt className="text-fg-2">Engine</dt>
              <dd className="font-mono text-fg">{health.data ? `${health.data.version} (${health.data.mode})` : health.error ? 'unreachable' : '…'}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-fg-2">Real road videos</dt>
              <dd className="text-fg">{CLIPS.map((c) => c.name).join(', ')}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-fg-2">Road routing</dt>
              <dd className="text-fg">{OSRM_URL ? 'OSRM' : 'Straight-line estimate'}</dd>
            </div>
          </dl>
          <p className="mt-3 text-[12.5px] leading-snug text-fg-3">
            Simulated in every demo build: Vahan document checks, 108/112/police dispatch, SMS warnings and e-challans.
          </p>
        </section>

        <section aria-labelledby="keys-h" className="panel p-5">
          <h2 id="keys-h" className="panel-title flex items-center gap-2">
            <Keyboard aria-hidden className="size-4 text-fg-2" />
            Keyboard
          </h2>
          <dl className="mt-3 space-y-2 text-[13.5px]">
            {[
              [['J', 'K'], 'Next or previous violation'],
              [['V'], 'Reveal plate and face (logged)'],
              [['A'], 'Approve'],
              [['R'], 'Reject with a reason'],
              [['Esc'], 'Close a dialog'],
            ].map(([keys, label]) => (
              <div key={String(label)} className="flex items-center justify-between gap-3">
                <dt className="text-fg-2">{label as string}</dt>
                <dd className="flex gap-1">
                  {(keys as string[]).map((k) => (
                    <Kbd key={k}>{k}</Kbd>
                  ))}
                </dd>
              </div>
            ))}
          </dl>
        </section>

        <section aria-labelledby="legal2-h" className="panel p-5">
          <h2 id="legal2-h" className="panel-title">
            Legal basis
          </h2>
          <ul className="mt-3 list-disc space-y-1.5 pl-5 text-[13.5px] leading-snug text-fg-2 marker:text-fg-3">
            {LEGAL_BASIS.map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="oss-h" className="panel p-5">
          <h2 id="oss-h" className="panel-title">
            Open-source credits
          </h2>
          <p className="mt-2 text-[13.5px] leading-relaxed text-fg-2">
            React, React Router, Vite, Tailwind CSS, Leaflet and React Leaflet, Recharts, Lucide icons. Map data &copy; OpenStreetMap
            contributors. Typefaces: Archivo, Atkinson Hyperlegible Next and Atkinson Hyperlegible Mono (SIL Open Font License).
          </p>
        </section>
      </aside>
    </div>
  )
}
