import { useMemo, useState, type FormEvent } from 'react'
import { BadgeCheck, BadgeX, CircleHelp, CloudAlert, Leaf, Search, ShieldCheck, ShieldX, type LucideIcon } from 'lucide-react'
import { api } from '../api'
import type { DocumentCheck, DocumentKind, DocumentValidity } from '../api/types'
import { Button, PlateText, ProvenanceBadge, StatusPill } from '../components/ui/primitives'
import { LEGAL_BASIS } from '../content/project'
import { cx } from '../lib/cx'
import { docLabel, docSays, needsFitness } from '../lib/documents'
import { fineTotal, paperFine } from '../lib/fines'
import { VEHICLE_LABEL } from '../lib/format'
import { useAsync } from '../lib/hooks'
import { DOC_TONE } from '../lib/tones'
import { payerFor } from '../lib/treatment'

/** Examples for the demo. No real vehicle has a TN 00 number. */
const EXAMPLES = [
  { plate: 'TN 00 AB 1234', label: 'Bike' },
  { plate: 'TN 00 CK 4410', label: 'Auto' },
  { plate: 'TN 00 BX 7781', label: 'Car' },
]

const KINDS: DocumentKind[] = ['insurance', 'registration_fitness', 'puc']
const ICON: Record<DocumentKind, LucideIcon> = { insurance: ShieldCheck, registration_fitness: BadgeCheck, puc: Leaf }
const EXPIRED_ICON: Record<DocumentKind, LucideIcon> = { insurance: ShieldX, registration_fitness: BadgeX, puc: CloudAlert }
const CARD: Record<DocumentValidity['status'], string> = {
  valid: 'border-safe/40 bg-safe/7',
  expiring: 'border-warning/45 bg-warning/8',
  expired: 'border-violation/50 bg-violation/7',
  unknown: 'border-line-strong bg-ink-2',
}
const TEXT: Record<DocumentValidity['status'], string> = { valid: 'text-safe', expiring: 'text-warning', expired: 'text-violation', unknown: 'text-fg-2' }

function DocumentCard({ doc, check }: { doc: DocumentValidity; check: DocumentCheck }) {
  const Icon = doc.status === 'unknown' ? CircleHelp : (doc.status === 'expired' ? EXPIRED_ICON : ICON)[doc.kind]
  const { head, date } = docSays(doc, check.checked_at)
  return (
    <li className={cx('rounded-[10px] border-2 p-4', CARD[doc.status])}>
      <Icon aria-hidden className={cx('size-8', TEXT[doc.status])} strokeWidth={2} />
      <p className="mt-3 text-[15px] font-[640] text-fg">{docLabel(doc.kind, check.vehicle_cls)}</p>
      <p className={cx('mt-0.5 text-[24px] leading-tight font-[760]', TEXT[doc.status])}>{head}</p>
      <p className="tabular mt-1 text-[14px] text-fg-2">{date}</p>
    </li>
  )
}

/** Type a number plate, see its papers. */
function CheckPlate() {
  const [typed, setTyped] = useState('')
  const [asked, setAsked] = useState(EXAMPLES[0].plate)
  const [empty, setEmpty] = useState(false)
  const result = useAsync(`doc-${asked}`, () => api.lookupDocuments(asked))
  const check = result.loading || result.error ? undefined : result.data
  const expired = check?.documents.filter((d) => d.status === 'expired') ?? []
  const fine = check ? fineTotal(expired.flatMap((d) => paperFine(d.kind, check.vehicle_cls) ?? [])) : null

  const submit = (e: FormEvent) => {
    e.preventDefault()
    setEmpty(!typed.trim())
    if (typed.trim()) setAsked(typed.trim().toUpperCase())
  }
  const error = empty ? 'Enter a plate like TN 09 AB 1234' : result.error?.message

  return (
    <section aria-labelledby="check-h" className="panel grid gap-6 p-5 sm:p-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.7fr)] lg:gap-8">
      <div>
        <h2 id="check-h" className="font-display text-[24px] leading-tight font-[700]">
          Check a number plate
        </h2>
        <p className="mt-1 text-[15px] text-fg-2">The camera reads the plate. The papers come back in a second.</p>
        <form onSubmit={submit} noValidate className="mt-5">
          <label>
            <span className="sr-only">Number plate</span>
            <input
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              placeholder="TN 09 AB 1234"
              autoComplete="off"
              spellCheck={false}
              aria-invalid={!!error}
              aria-describedby={error ? 'plate-err' : undefined}
              className="h-16 w-full rounded-[8px] border-[3px] border-asphalt bg-white px-3 text-center text-[28px] font-[780] tracking-[0.06em] text-asphalt uppercase placeholder:text-fg-3/60"
              style={{ fontStretch: '82%' }}
            />
          </label>
          <Button type="submit" variant="primary" size="lg" icon={Search} className="mt-3 w-full">
            Check the papers
          </Button>
        </form>
        {error ? (
          <p id="plate-err" role="alert" className="mt-2 text-[14px] text-violation">
            {error}
          </p>
        ) : null}
        <p className="mt-5 text-[14px] text-fg-2">Or try an example:</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {EXAMPLES.map((x) => (
            <Button
              key={x.plate}
              size="sm"
              aria-pressed={asked === x.plate}
              variant={asked === x.plate ? 'primary' : 'secondary'}
              onClick={() => {
                setTyped('')
                setEmpty(false)
                setAsked(x.plate)
              }}
            >
              {x.label}
            </Button>
          ))}
        </div>
        <p className="mt-2 text-[13px] text-fg-2">No real vehicle has a TN 00 number.</p>
      </div>

      <div aria-live="polite" className="min-h-[330px]">
        {check ? (
          <>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <PlateText className={cx('!border-[2.5px] !text-[24px]', needsFitness(check.vehicle_cls) && '!bg-marigold')}>{asked}</PlateText>
              <span className="text-[17px] font-[640]">{VEHICLE_LABEL[check.vehicle_cls]}</span>
              <ProvenanceBadge kind="simulated" size="sm" className="ml-auto" title="From a simulated Vahan service with fake records." />
            </div>
            <ul className="mt-4 grid gap-3 sm:grid-cols-3">
              {KINDS.map((k) => check.documents.find((d) => d.kind === k)!).map((d) => (
                <DocumentCard key={d.kind} doc={d} check={check} />
              ))}
            </ul>
            <dl className="mt-5 grid gap-x-6 gap-y-3 text-[15px] leading-snug sm:grid-cols-2">
              <div>
                <dt className="text-[13.5px] text-fg-2">What happens next</dt>
                <dd className="mt-0.5 font-[600]">
                  {expired.length
                    ? fine
                      ? `A fine of ${fine} waits for an officer. Nothing is sent before they say yes.`
                      : `The owner gets a message to renew.`
                    : 'Nothing. All papers are in order.'}
                </dd>
              </div>
              <div>
                <dt className="text-[13.5px] text-fg-2">If this vehicle causes a crash</dt>
                <dd className="mt-0.5 font-[600]">{payerFor(check).insured ? 'Its insurer pays for the treatment of the injured.' : 'No insurer pays. The government fund has to.'}</dd>
              </div>
            </dl>
          </>
        ) : (
          <p className="text-[15px] text-fg-2">{result.loading ? 'Checking…' : 'Type a plate to see its papers.'}</p>
        )}
      </div>
    </section>
  )
}

const TILE: Record<DocumentKind, string> = { insurance: 'No insurance', registration_fitness: 'No FC or registration', puc: 'No pollution certificate' }

/** Vehicles seen today whose papers have run out. */
function SeenToday() {
  const flags = useAsync('doc-flags', () => api.listDocumentFlags())
  const [kind, setKind] = useState<DocumentKind>('insurance')
  const expired = useMemo(() => {
    const by: Record<DocumentKind, DocumentCheck[]> = { insurance: [], registration_fitness: [], puc: [] }
    for (const c of flags.data ?? []) for (const d of c.documents) if (d.status === 'expired') by[d.kind].push(c)
    return by
  }, [flags.data])

  return (
    <section aria-labelledby="seen-h" className="panel overflow-hidden">
      <div className="px-5 pt-5 sm:px-6">
        <h2 id="seen-h" className="panel-title">
          Seen on the road today with expired papers
        </h2>
        <p className="mt-0.5 text-[14px] text-fg-2">Made-up vehicles. With the real Vahan service this list fills itself from the plates the cameras read.</p>
      </div>
      <div role="group" aria-label="Which papers" className="grid grid-cols-3 gap-2.5 p-5 sm:gap-3 sm:px-6">
        {KINDS.map((k) => (
          <button
            key={k}
            type="button"
            aria-pressed={kind === k}
            onClick={() => setKind(k)}
            className={cx(
              'rounded-[10px] border-2 px-3 py-3 text-left transition-colors sm:px-4',
              kind === k ? 'border-asphalt bg-marigold-3' : 'border-line bg-ink-1 hover:border-line-strong hover:bg-ink-2',
            )}
          >
            <span className="numeral block text-[32px] leading-none text-fg">{flags.data ? expired[k].length : '…'}</span>
            <span className="mt-1.5 block text-[14px] leading-tight font-[620] text-fg">{TILE[k]}</span>
          </button>
        ))}
      </div>
      <ul className="max-h-[420px] overflow-y-auto border-t border-line">
        {expired[kind].map((c, i) => {
          const doc = c.documents.find((d) => d.kind === kind)!
          return (
            <li key={`${c.plate_masked}-${i}`} className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-b border-line px-5 py-3 last:border-0 sm:px-6">
              <PlateText className={cx('w-[118px] justify-center', needsFitness(c.vehicle_cls) && '!bg-marigold')}>{c.plate_masked}</PlateText>
              <span className="w-[120px] text-[15px] font-[600]">{VEHICLE_LABEL[c.vehicle_cls]}</span>
              <span className="tabular text-[14px] text-fg-2">
                {docLabel(kind, c.vehicle_cls)} {docSays(doc, c.checked_at).date.replace(/^E/, 'e')}
              </span>
              <StatusPill tone={DOC_TONE.expired} className="ml-auto !py-0.5 text-[12.5px]">
                {docSays(doc, c.checked_at).ago}
              </StatusPill>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

export default function DocumentsPage() {
  return (
    <div className="space-y-5">
      <p className="hatch-sim rounded-[10px] border border-sim/50 px-5 py-3.5 text-[15px] leading-snug">
        <ProvenanceBadge kind="simulated" size="sm" className="mr-2.5" />
        All records here are made up. The real check needs access to Vahan, the government's vehicle database.
      </p>
      <CheckPlate />
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <SeenToday />
        <section aria-labelledby="why-h" className="panel p-5 sm:p-6">
          <h2 id="why-h" className="panel-title">
            Why it matters
          </h2>
          <p className="numeral mt-3 text-[64px] leading-none text-violation">54%</p>
          <p className="mt-2 text-[16px] leading-snug">
            of vehicles on Indian roads had no insurance, most of them two-wheelers. When one of them hits somebody, no insurer pays.
          </p>
          <p className="mt-1.5 text-[13px] text-fg-2">Reply in Parliament, March 2023.</p>
          <h3 className="mt-6 text-[15px] font-[680]">Who needs an FC?</h3>
          <p className="mt-1 text-[15px] leading-snug text-fg-2">
            Autos, buses and trucks need a fitness certificate. Private bikes and cars do not: their registration is valid for 15 years.
          </p>
          <h3 className="mt-6 text-[15px] font-[680]">Is checking by camera allowed?</h3>
          <ul className="mt-1.5 space-y-1 text-[14px] leading-snug text-fg-2">
            {LEGAL_BASIS.map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  )
}
