/**
 * Where each demo camera hangs on the drawn street. Demo Camera 01 is the simulated junction, with
 * known geometry; the others look at other stretches of the same road, so their pictures differ.
 */
import { SIM_CAMERA, type CameraModel } from '../../lib/scene'

const at = (x: number, y: number, z: number, yawDeg: number, pitchDeg: number, focal = 1300): CameraModel => ({ x, y, z, yawDeg, pitchDeg, focal, cx: 960, cy: 540 })

const VIEW: Record<string, CameraModel> = {
  'cam-01': SIM_CAMERA,
  // near the bus stop, looking up the road
  'cam-02': at(9.2, 36, 8.6, -19, 17),
  // across the crossing from the far side
  'cam-03': at(-9.2, 50, 9, 163.5, 17),
  // the crossing from the near side, right-hand kerb
  'cam-04': at(9.4, -3, 8.2, -21, 18),
  // further up, left-hand kerb
  'cam-05': at(-9, 92, 9.4, 17, 17),
  // the stretch before the junction
  'cam-06': at(9.2, -62, 9, -18, 17),
}

export const viewOf = (cameraId: string): CameraModel => VIEW[cameraId] ?? SIM_CAMERA
