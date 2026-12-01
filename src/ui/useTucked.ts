import { useMemo } from 'react'
import { lookEarly, useEarly } from '@/lib/early'
import { earlyKey, tuckedBy } from '@/lib/reread'
import type { Slip } from '@/lib/types'
import { usePeople } from '@/session'

/** What is tucked away until its page because I am reading its book again, and looking at it before. */
export function useTucked() {
  const { db, me } = usePeople()
  const early = useEarly()
  return useMemo(() => {
    const by = tuckedBy(db, me.id, early)
    return {
      isTucked: (slip: Slip) => by(slip) !== null,
      look: (slip: Slip) => {
        const reading = by(slip)
        if (reading) lookEarly(earlyKey(reading, slip))
      },
    }
  }, [db, me.id, early])
}
