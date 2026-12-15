import { useMemo, useState, type FormEvent } from 'react'
import { Search, ShieldAlert } from 'lucide-react'
import { api } from '../api'
import type { DocStatus, DocumentCheck, DocumentKind } from '../api/types'
import { useAsync } from '../lib/hooks'
import { DOC_LABEL, DOC_STATUS_LABEL, VEHICLE_LABEL, fmtDate, fmtDateTime } from '../lib/format'
import { DOC_TONE } from '../lib/tones'
import { LEGAL_BASIS } from '../content/project'
import { DocumentStatusList } from '../components/events/DocumentStatusList'
import { Button, PlateText, ProvenanceBadge, Segmented, StatusPill } from '../components/ui/primitives'

type Filter = 'all' | DocumentKind
const KINDS: DocumentKind[] = ['insurance', 'registration_fitness', 'puc']
const SEVERITY: Record<DocStatus, number> = { expired: 0, expiring: 1, unknown: 2, valid: 3 }

function Lookup() {
  const [plate, setPlate] = useState('')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<{ plate: string; check: DocumentCheck } | null>(null)
  const [error, setError] = useState<string | null>(null)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const p = plate.trim()
    if (!p) {
      setError('Enter a plate like TN 09 AB 1234')
      return
    }
    setBusy(true)
    setError(null)
    try {
      // The plate goes in the request body, never in the URL.
      const check = await api.lookupDocuments(p)
      setResult({ plate: p.toUpperCase(), check })
    } catch (err) {
      setResult(null)
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section aria-labelledby="lookup-h" className="panel p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id="lookup-h" className="panel-title">
            Check a plate
          </h2>
          <p className="mt-0.5 text-[13px] text-fg-2">The plate is sent in the request body and is not kept in the address bar or history.</p>
        </div>
        <ProvenanceBadge kind="simulated" size="sm" />
      </div>
      <form onSubmit={(e) => void submit(e)} className="mt-4 flex items-end gap-3" noValidate>
        <label className="flex-1">
          <span className="mb-1.5 block text-[13.5px] text-fg-2">Number plate</span>
          <input
            value={plate}
            onChange={(e) => setPlate(e.target.value)}
            placeholder="TN 09 AB 1234"
            autoComplete="off"
            spellCheck={false}
            aria-invalid={!!error}
            aria-describedby={error ? 'lookup-err' : undefined}
            className="h-11 w-full rounded-[var(--radius-control)] border border-line-strong bg-ink-0 px-3 font-mono text-[16px] tracking-[0.08em] text-fg uppercase placeholder:normal-case placeholder:tracking-normal placeholder:text-fg-3"
          />
        </label>
        <Button type="submit" variant="primary" size="lg" icon={Search} disabled={busy}>
          {busy ? 'Checking…' : 'Check'}
        </Button>
      </form>
      {error ? (
        <p id="lookup-err" role="alert" className="mt-2 text-[13.5px] text-warning">
          {error}
        </p>
      ) : null}
      <div aria-live="polite">
        {result ? (
          <div className="hatch-sim mt-5 rounded-[10px] border border-sim/45 p-4">
            <div className="rounded-md bg-ink-1/94 p-4">
              <div className="mb-3 flex items-center justify-between gap-3">
                <PlateText>{result.plate}</PlateText>
                <span className="text-[12.5px] text-fg-3">Checked {fmtDateTime(result.check.checked_at)}</span>
              </div>
              <DocumentStatusList check={result.check} />
            </div>
            <p className="mt-2 text-[12.5px] text-fg-2">From the simulated Vahan service. Fake records, made up from the plate text.</p>
          </div>
        ) : null}
      </div>
    </section>
  )
}

export default function DocumentsPage() {
  const flags = useAsync('doc-flags', () => api.listDocumentFlags())
  const [filter, setFilter] = useState<Filter>('all')
  const list = useMemo(() => {
    const all = flags.data ?? []
    return all
      .filter((c) => filter === 'all' || c.documents.some((d) => d.kind === filter && d.status !== 'valid'))
      .sort((a, b) => Math.min(...a.documents.map((d) => SEVERITY[d.status])) - Math.min(...b.documents.map((d) => SEVERITY[d.status])))
  }, [flags.data, filter])
  const counts = useMemo(() => {
    const c: Record<DocumentKind, number> = { insurance: 0, registration_fitness: 0, puc: 0 }
    for (const x of flags.data ?? []) for (const d of x.documents) if (d.status === 'expired') c[d.kind]++
    return c
  }, [flags.data])

  return (
    <div className="space-y-5">
      <div className="hatch-sim flex items-start gap-3 rounded-[10px] border border-sim/50 px-5 py-4">
        <ShieldAlert aria-hidden className="mt-0.5 size-5 shrink-0 text-sim" />
        <div className="rounded-md text-[14.5px] leading-relaxed text-fg">
          <p className="font-semibold">
            <span className="mr-2">
              <ProvenanceBadge kind="simulated" size="sm" />
            </span>
            Every record on this page comes from a simulated Vahan service with fake data.
          </p>
          <p className="mt-1 text-fg-2">
            Real document checks need access to the government Vahan database, which this hackathon build does not have. The
            screens show how the check would work and what an officer would see.
          </p>
        </div>
      </div>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,4fr)_minmax(0,7fr)]">
        <div className="space-y-5">
          <Lookup />
          <section aria-labelledby="legal-h" className="panel p-5">
            <h2 id="legal-h" className="panel-title">
              Legal basis for camera enforcement
            </h2>
            <ul className="mt-3 list-disc space-y-1.5 pl-5 text-[14px] leading-snug text-fg-2 marker:text-fg-3">
              {LEGAL_BASIS.map((l) => (
                <li key={l}>{l}</li>
              ))}
            </ul>
            <p className="mt-3 text-[13px] text-fg-3">Listed for context. TRAZEAI does not issue anything on its own: a person approves every action.</p>
          </section>
        </div>

        <section aria-labelledby="flags-h" className="panel">
          <div className="flex flex-wrap items-start justify-between gap-3 px-5 pt-4 pb-3">
            <div>
              <h2 id="flags-h" className="panel-title">
                Vehicles seen with document problems
              </h2>
              <p className="mt-0.5 text-[13px] text-fg-2">
                Plates read by the cameras, checked against the simulated service. Expired: {counts.insurance} insurance,{' '}
                {counts.registration_fitness} registration or fitness, {counts.puc} PUC.
              </p>
            </div>
            <ProvenanceBadge kind="simulated" size="sm" />
          </div>
          <div className="px-5 pb-3">
            <Segmented<Filter>
              size="sm"
              label="Document"
              value={filter}
              onChange={setFilter}
              options={[
                { value: 'all', label: 'All' },
                ...KINDS.map((k) => ({ value: k, label: DOC_LABEL[k] })),
              ]}
            />
          </div>
          <div className="max-h-[640px] overflow-y-auto">
            <table className="w-full border-collapse text-left text-[14px]">
              <thead className="sticky top-0 bg-ink-1">
                <tr className="border-y border-line text-[12.5px] text-fg-2">
                  <th scope="col" className="px-5 py-2 font-semibold">Vehicle</th>
                  {KINDS.map((k) => (
                    <th key={k} scope="col" className="px-3 py-2 font-semibold">
                      {DOC_LABEL[k]}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {flags.loading && !flags.data ? (
                  <tr>
                    <td colSpan={4} className="px-5 py-5 text-fg-2">
                      Loading…
                    </td>
                  </tr>
                ) : null}
                {list.map((c, i) => (
                  <tr key={`${c.plate_masked}-${i}`} className="border-b border-line last:border-0">
                    <td className="px-5 py-2.5">
                      <PlateText className="text-[12px]">{c.plate_masked}</PlateText>
                      <span className="mt-1 block text-[12.5px] text-fg-2">{VEHICLE_LABEL[c.vehicle_cls]}</span>
                    </td>
                    {KINDS.map((k) => {
                      const d = c.documents.find((x) => x.kind === k)
                      return (
                        <td key={k} className="px-3 py-2.5">
                          {d ? (
                            <span className="flex flex-col items-start gap-0.5">
                              <StatusPill tone={DOC_TONE[d.status]} className="!py-0 text-[11.5px]">
                                {DOC_STATUS_LABEL[d.status]}
                              </StatusPill>
                              {d.valid_until ? <span className="tabular text-[12px] text-fg-3">{fmtDate(d.valid_until)}</span> : null}
                            </span>
                          ) : (
                            <span className="text-fg-3">Not checked</span>
                          )}
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  )
}
