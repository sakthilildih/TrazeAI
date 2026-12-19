/** The checks that run in the browser. The plate cases are shared with the Python engine, so both must agree. */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, test } from 'node:test'
import type { EventType } from '../src/api/types'
import { confirmationGate, defaultBoardPolicy, plateForBoard } from '../src/lib/boardPolicy'
import { docSays } from '../src/lib/documents'
import { fineTotal, photoFines } from '../src/lib/fines'
import { applyH, invert3, multiply } from '../src/lib/homography'
import { crashAlarm } from '../src/vision/crash'
import { cover, headsOn, indianNumber, phoneAt, singles, violationsOf } from '../src/vision/rules'

const plates = JSON.parse(readFileSync(new URL('../../tests/plates.json', import.meta.url), 'utf8')) as { valid: Record<string, string>; invalid: string[] }

describe('number plates', () => {
  for (const [raw, want] of Object.entries(plates.valid)) test(`${raw} is ${want}`, () => assert.equal(indianNumber(raw)?.text, want))
  test('does not guess when it cannot be an Indian number', () => plates.invalid.forEach((raw) => assert.equal(indianNumber(raw), null, raw)))
})

describe('what one photo shows', () => {
  const bike = [0, 0, 100, 200, 0.9, 0]
  const head = (kind: number, sure: number) => [[40, 10, 60, 30, sure, kind]]
  test('a head is bare only when both looks agree', () => {
    assert.equal(headsOn(bike, head(1, 0.9), head(1, 0.8))[0].helmet, false)
    assert.equal(headsOn(bike, head(1, 0.9), head(2, 0.8))[0].helmet, true)
  })
  test('a phone counts only near a head or hand', () => {
    const heads = headsOn(bike, head(2, 0.9), head(2, 0.9))
    assert.ok(phoneAt([[62, 15, 70, 30, 0.8, 0]], heads, bike))
    assert.equal(phoneAt([[62, 170, 70, 185, 0.8, 0]], heads, bike), null)
  })
  test('a safe ride has no violation', () => assert.deepEqual(violationsOf({ heads: [{ helmet: true, bare: 0, sure: 0.9 }], three: 0.1, phone: null } as never), []))
  test('the same thing found twice is kept once', () => {
    assert.equal(singles([[0, 0, 10, 10, 0.9, 1], [0, 0, 10, 11, 0.5, 1], [50, 50, 60, 60, 0.7, 1]], 0.5).length, 2)
    assert.ok(Math.abs(cover([0, 0, 10, 10], [0, 0, 10, 5]) - 0.5) < 1e-6)
  })
})

describe('crash alarm', () => {
  const at = (...scores: number[]) => scores.map((sure) => [{ box: [100, 100, 200, 200] as [number, number, number, number], sure }])
  test('a sudden high score is an alarm', () => assert.ok(crashAlarm(at(0.1, 0.1, 0.2, 0.1, 0.9, 0.9, 0.9))))
  test('one high picture is not', () => assert.equal(crashAlarm(at(0.1, 0.1, 0.2, 0.1, 0.1, 0.1, 0.9)), null))
  test('cars that always stand close together are not', () => assert.equal(crashAlarm(at(0.8, 0.8, 0.8, 0.8, 0.9, 0.9, 0.9)), null))
  test('says nothing in the first second', () => assert.equal(crashAlarm(at(0.9, 0.9, 0.9)), null))
})

describe('fines and the board', () => {
  test('three on a bike without a helmet costs 2,000', () => assert.equal(fineTotal(photoFines(['no_helmet', 'triple_riding'])), '₹2,000'))
  test('a range in the law is shown with a plus', () => assert.equal(fineTotal(photoFines(['phone_use'])), '₹1,000+'))
  test('speed is feedback and never a fine', () => assert.equal(fineTotal(photoFines(['overspeed' as EventType])), null))
  test('the board hides part of the plate', () => assert.equal(plateForBoard('TN 74 AB 3597', null, 'partial'), 'TN 74 •• 3597'))
  test('the board can hide all of it', () => assert.equal(plateForBoard('TN 74 AB 3597', null, 'hidden'), null))
  test('an unsure alert never reaches the board', () => {
    const p = defaultBoardPolicy('led-01')
    assert.match(confirmationGate({ confidence: 0.5, votes: { frames: 10, agree: 9 } } as never, p) ?? '', /not sure enough/)
    assert.match(confirmationGate({ confidence: 0.9, votes: { frames: 3, agree: 3 } } as never, p) ?? '', /needs 8/)
    assert.equal(confirmationGate({ confidence: 0.9, votes: { frames: 10, agree: 9 } } as never, p), null)
  })
})

describe('papers and the road', () => {
  test('expired insurance says when', () => assert.equal(docSays({ kind: 'insurance', valid_until: '2026-12-09', status: 'expired' } as never, '2026-12-19').ago, '10 days ago'))
  test('a missing paper is not called expired', () => assert.equal(docSays({ kind: 'insurance', valid_until: null, status: 'unknown' } as never, '2026-12-19').head, 'No record'))
  test('picture to road and back gives the same point', () => {
    const H = [0.05, 0.01, 2, 0, 0.08, 1, 0, 0.0004, 1]
    const p = applyH(multiply(invert3(H)!, H), { x: 640, y: 360 })!
    assert.ok(Math.abs(p.x - 640) < 1e-6 && Math.abs(p.y - 360) < 1e-6)
  })
})
