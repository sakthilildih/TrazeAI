/**
 * What our own tests found. The helmet and triple riding numbers are written by training/test_rules.py,
 * so nobody types them in. The close photo numbers are the test scores of training/train.py (runs/helmet_test.csv
 * and runs/plate_test.csv), as shares of 100. The others come from docs/ACCIDENT.md, docs/ROAD_TEST.md and
 * engine/README.md.
 */
import type { AccuracyRow } from '../api/types'
import test from './test-results.json'

const pair = (v: number[]): [number, number] => [v[0], v[1]]
const STREET = `${test.clips} street clips from Myanmar that no model had seen`

export const ACCURACY: AccuracyRow[] = [
  {
    id: 'helmet_close',
    name: 'Helmet, close camera',
    status: 'tested',
    tested_on: '253 Indian photos that the model had not seen',
    right: [88, 100],
    caught: [83, 100],
    says: 'When the bike is near, it works well. With rain, fog or night added to the same photos it is still right 85 to 88 times in 100.',
  },
  {
    id: 'plate_close',
    name: 'Number plate, close camera',
    status: 'tested',
    tested_on: '187 photos with Indian plates that the model had not seen',
    right: [94, 100],
    caught: [97, 100],
    says: 'It finds the plate in the photo. In the street videos here a plate is only about 25 pixels wide, too small to read, and TRAZEAI does not guess.',
  },
  {
    id: 'no_helmet',
    name: 'No helmet, street camera',
    status: 'tested',
    tested_on: STREET,
    right: pair(test.no_helmet.right),
    caught: pair(test.no_helmet.caught),
    board_right: pair(test.no_helmet.board_right),
    says: 'Far away the heads are small, and a black helmet looks like hair. So the camera should hang close to the road.',
  },
  {
    id: 'triple_riding',
    name: 'Triple riding, street camera',
    status: 'tested',
    tested_on: STREET,
    right: pair(test.triple_riding.right),
    caught: pair(test.triple_riding.caught),
    says: 'Rare, so this is a small test. People who sit close together hide each other, and small children are missed. It stays quiet unless two models agree.',
  },
  {
    id: 'overspeed',
    name: 'Speed',
    status: 'by_eye',
    tested_on: 'The Mumbai clip, measured with the lane lines',
    says: 'A vehicle keeps the same speed from far to near, within 1 to 4 km/h. Not compared with a speed gun yet, so it is an estimate.',
  },
  {
    id: 'wrong_side',
    name: 'Wrong side',
    status: 'by_eye',
    tested_on: 'The Mandalay clip',
    says: 'It found the one scooter that rides against the traffic, with no false alarm. There is no public test for this.',
  },
  {
    id: 'phone_use',
    name: 'Phone while riding',
    status: 'by_eye',
    tested_on: 'Five street clips',
    says: 'Experimental. It works when the bike is near. Far away it takes mirrors and lights for phones.',
  },
  {
    id: 'crash',
    name: 'Crash',
    status: 'not_ready',
    tested_on: '90 crash pictures and 13 crash videos that it had not seen',
    says: 'Too weak: it found 2 of the 90 pictures and none of the 13 videos. So the crash in this demo is staged, and an officer always decides.',
  },
]
