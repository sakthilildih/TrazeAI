import {
  ArrowLeftRight,
  FileX,
  Footprints,
  Gauge,
  Hand,
  HardHat,
  Siren,
  Smartphone,
  Users,
  type LucideIcon,
} from 'lucide-react'
import type { EventType } from '../../api/types'

export const EVENT_ICON: Record<EventType, LucideIcon> = {
  no_helmet: HardHat,
  triple_riding: Users,
  overspeed: Gauge,
  wrong_side: ArrowLeftRight,
  phone_use: Smartphone,
  near_miss: Footprints,
  fail_to_yield: Hand,
  crash: Siren,
  document_expired: FileX,
}
