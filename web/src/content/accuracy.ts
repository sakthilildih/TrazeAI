/**
 * What our own tests found. Full tables, also for cameras far from the road: engine/README.md.
 * The street and wrong side numbers are written by training/test_rules.py and training/test_one_way.py.
 * Model tests: training/train.py. Crash: docs/ACCIDENT.md.
 */
import type { AccuracyRow } from '../api/types'
import test from './test-results.json'

const pair = (v: number[]): [number, number] => [v[0], v[1]]

export const ACCURACY: AccuracyRow[] = [
  {
    id: 'no_helmet',
    name: 'No helmet',
    status: 'tested',
    tested_on: '96 road camera pictures from Tamil Nadu. The model had not seen them',
    right: [66, 66],
    says: `Every alert was right, and about 9 of 10 bare heads were found. In a second test with 253 other Indian photos, 88% of its marks were right and it found 83%. The camera must be near the road: from far away only ${test.no_helmet.right[0]} of ${test.no_helmet.right[1]} alerts were right.`,
  },
  {
    id: 'plate',
    name: 'Number plate',
    status: 'tested',
    tested_on: '187 photos with Indian plates that the model had not seen',
    right: [94, 100],
    caught: [97, 100],
    says: 'This is finding the plate. Reading the number needs a near camera. When the number does not fit the Indian pattern, TRAZEAI does not guess.',
  },
  {
    id: 'phone_use',
    name: 'Phone',
    status: 'tested',
    tested_on: 'Photos of people with phones, from the FPI-Det dataset',
    right: [91, 100],
    caught: [86, 100],
    says: 'These photos are not from road cameras, so on the road it stays experimental and an officer always checks it.',
  },
  {
    id: 'wrong_side',
    name: 'Wrong side',
    status: 'tested',
    tested_on: `${test.wrong_side.minutes} minutes of public road video with ${test.wrong_side.riders} riders (CATTAC)`,
    right: pair(test.wrong_side.right),
    caught: pair(test.wrong_side.caught),
    says: 'Nobody draws an arrow on the road. The system learns the direction from the traffic, then finds who goes against it. In the two videos kept only for testing it found all 6.',
  },
  {
    id: 'triple_riding',
    name: 'Three on a bike',
    status: 'tested',
    tested_on: `${test.clips} street clips that no model had seen`,
    right: pair(test.triple_riding.right),
    caught: pair(test.triple_riding.caught),
    says: `People who sit close together hide each other, and small children are missed. Of the surest alerts, ${test.triple_riding.board_right[0]} of ${test.triple_riding.board_right[1]} were right.`,
  },
  {
    id: 'overspeed',
    name: 'Speed',
    status: 'estimate',
    tested_on: 'One road video, measured with the lane lines',
    says: 'A vehicle keeps the same speed from far to near, within 1 to 4 km/h. It has not been compared with a speed gun yet, so it is shown to the rider and never becomes a fine.',
  },
  {
    id: 'crash',
    name: 'Crash',
    status: 'not_ready',
    tested_on: '90 crash pictures and 13 crash videos that it had not seen',
    says: 'It found only 2 of the 90 pictures, so we do not use it. The crash in this demo is staged to show what happens after one.',
  },
]
