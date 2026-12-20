import {it,expect} from 'vitest'
import {surfaceMeshStudy,surfaceMeshExamples} from '@math3d/core'
it("N107 distinguishes nonunique directions and unit principal lines",()=>{
 const sphere=surfaceMeshStudy(surfaceMeshExamples[0])
 const c=sphere.differential(sphere.levels[0].cells[40].point).curvature
 expect(c.directionStatus).toBe("umbilic")
 expect(c.principalDirections).toBeNull()
 const s=surfaceMeshStudy(surfaceMeshExamples[2]).differential([0,0]).curvature
 expect(s.k1).toBeCloseTo(1)
 expect(s.k2).toBeCloseTo(-1)
 for(const line of s.principalDirections!) expect(Math.hypot(...line)).toBeCloseTo(1)
})
