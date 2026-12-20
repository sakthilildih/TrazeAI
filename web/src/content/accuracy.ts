/**
 * What my own tests found. Full tables, also for cameras far from the road: engine/README.md.
 * The street and wrong side numbers are written by training/test_rules.py and training/test_one_way.py.
 * Model tests: training/train.py. Crash: training/crash.py.
 */
import type { AccuracyRow } from '../api/types'
import road from './street.json'
import test from './test-results.json'

const pair = (v: number[]): [number, number] => [v[0], v[1]]

export const ACCURACY: AccuracyRow[] = [
  {
    id: 'road_test',
    name: 'My road test in Chennai',
    status: 'tested',
    tested_on: `${road.clips} clips I filmed on 20 December 2026, ${Math.round(road.seconds)} seconds, ${road.vehicles} vehicles`,
    right: [road.right, road.judged],
    says: `No helmet and three on a bike, judged by eye. It missed ${road.missed} bare heads and one group of three, and ${road.too_short} bikes passed too quickly. Some limits were set while looking at these clips, so this is not an independent test.`,
  },
  {
    id: 'no_helmet',
    name: 'No helmet',
    status: 'tested',
    tested_on: '96 road camera pictures from Tamil Nadu. The model had not seen them',
    right: [66, 66],
    says: `Every alert was right, and about 9 of 10 bare heads were found. In a second test with 253 other Indian photos, 88% of its marks were right and it found 83%. With rain and night effects added to those photos it found 83% and 79%. Real night and rain video is not tested yet. The camera must be near the road: from far away only ${test.no_helmet.right[0]} of ${test.no_helmet.right[1]} alerts were right.`,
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
    tested_on: `${test.crash.caught[1]} CCTV crashes it had not seen, and ${test.crash.minutes} minutes of normal traffic`,
    caught: pair(test.crash.caught),
    says: `It finds most crashes, but it also gave ${test.crash.false} false alarms in the ${test.crash.minutes} minutes of normal traffic. The alarm limits were chosen on the same crashes, so new ones may be harder. Experimental. The ambulance call in this demo is simulated.`,
  },
]
