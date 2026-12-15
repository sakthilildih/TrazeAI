import type { DocumentCheck } from '../../api/types'
import { DOC_LABEL, DOC_STATUS_LABEL, fmtDate } from '../../lib/format'
import { DOC_TONE } from '../../lib/tones'
import { StatusPill } from '../ui/primitives'

/** Insurance / registration-fitness / PUC validity rows. Always from the simulated Vahan in this build. */
export function DocumentStatusList({ check, dense }: { check: DocumentCheck; dense?: boolean }) {
  return (
    <ul className={dense ? 'space-y-1.5' : 'space-y-2'}>
      {check.documents.map((d) => (
        <li key={d.kind} className="flex items-start justify-between gap-3 text-[14px]">
          <span className="pt-0.5 text-fg-2">{DOC_LABEL[d.kind]}</span>
          <span className={dense ? 'flex flex-col items-end gap-0.5' : 'flex items-center gap-2.5'}>
            {!dense && d.valid_until ? <span className="tabular text-[13px] text-fg-3">{fmtDate(d.valid_until)}</span> : null}
            <StatusPill tone={DOC_TONE[d.status]}>{DOC_STATUS_LABEL[d.status]}</StatusPill>
            {dense && d.valid_until ? <span className="tabular text-[12px] text-fg-3">until {fmtDate(d.valid_until)}</span> : null}
          </span>
        </li>
      ))}
    </ul>
  )
}
