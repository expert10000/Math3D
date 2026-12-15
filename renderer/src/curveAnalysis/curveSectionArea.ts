import { ShapeUtils, Vector2 } from "three";
import { classifySectionRegions, measureSectionRegionAreaProperties, SECTION_AREA_PROPERTIES_UNAVAILABLE, triangulateSectionCap } from "../geometry/meshSectionRegions";
import { addVec3, dotVec3, normalizeVec3, planeBasis, scaleVec3, subVec3 } from "../geometry/vec";
import { readCurveRecipe } from "./curveRecipe";
import { scenePolylinePath, type CurveSceneEntry, type CurveSceneState } from "./curveScene";
import { makeWorkflowEvidence, workflowSource } from "./curveWorkflowEvidence";
import { GEOMETRY_SECTION_CURVE_FAMILY } from "./geometrySectionHandoff";

const PLANE_TOLERANCE = 1e-6;
const BOUNDARY_TOLERANCE = 2 * PLANE_TOLERANCE;

export type CurveSectionAreaSource = Pick<CurveSceneEntry, "group" | "definition">;
export type CurveSectionAreaFill = NonNullable<ReturnType<typeof triangulateSectionCap>>;

function sectionProvenance({ group, definition }: CurveSectionAreaSource) {
    const settings = definition.source.settings;
    const dependency = definition.dependencies.find(item => item.module === "geometry" && item.relation === "section-boundary");
    if (definition.dimension !== 3 || definition.representation !== "polyline"
        || definition.source.familyId !== GEOMETRY_SECTION_CURVE_FAMILY || readCurveRecipe(definition)
        || !dependency || !settings)
        throw new Error("Select recorded boundaries from one Geometry section transfer.");

    const { sectionOriginX: x, sectionOriginY: y, sectionOriginZ: z,
        sectionNormalX: nx, sectionNormalY: ny, sectionNormalZ: nz, sectionTransferId } = settings;
    if (typeof x !== "number" || typeof y !== "number" || typeof z !== "number"
        || ![x, y, z].every(Number.isFinite)
        || typeof nx !== "number" || typeof ny !== "number" || typeof nz !== "number")
        throw new Error("A boundary is missing its recorded section plane.");
    const normal = normalizeVec3({ x: nx, y: ny, z: nz });
    const basis = normal && planeBasis(normal);
    if (!normal || !basis) throw new Error("A boundary has an invalid recorded section normal.");

    const transfer = typeof sectionTransferId === "string" && sectionTransferId ? sectionTransferId : null;
    if (!transfer && !group) throw new Error("Keep older section boundaries in their imported group to measure them together.");
    const key = JSON.stringify([dependency.objectId, dependency.revision, transfer, transfer ? null : group,
        x, y, z, nx, ny, nz, definition.units.position, definition.coordinateSystem]);
    return { key, transfer, group, dependency, origin: { x, y, z }, normal, basis };
}

export function measureCurveSectionArea(sources: CurveSectionAreaSource[]) {
    if (!sources.length) throw new Error("Select one or more Geometry section boundaries.");
    const plane = sectionProvenance(sources[0]);
    if (sources.slice(1).some(source => sectionProvenance(source).key !== plane.key))
        throw new Error("Select boundaries from one Geometry section transfer with the same recorded plane and units.");

    const { origin, normal, basis: { u, v } } = plane;
    const project = (point: typeof origin) => {
        const relative = subVec3(point, origin);
        return new Vector2(dotVec3(relative, u), dotVec3(relative, v));
    };
    const loops = sources.map(({ definition }) => {
        const name = definition.identity.label;
        if (!definition.domain.closed) throw new Error(name + " is open. Area requires closed boundaries.");
        // The classifier closes rings itself. The scene path includes the closing vertex.
        const path = scenePolylinePath(definition).slice(0, -1);
        if (path.length < 3) throw new Error(name + " needs at least three boundary vertices.");
        const points = path.map(([x, y, z]) => {
            const point = { x, y, z };
            const offset = dotVec3(subVec3(point, origin), normal);
            if (!Number.isFinite(offset) || Math.abs(offset) > PLANE_TOLERANCE)
                throw new Error(name + " has vertices off the recorded section plane.");
            return subVec3(point, scaleVec3(normal, offset));
        });
        return { points, area: Math.abs(ShapeUtils.area(points.map(project))) };
    });
    const { regions, area, areaUnavailableReason } = classifySectionRegions(loops, project, BOUNDARY_TOLERANCE);
    if (area === null || !Number.isFinite(area) || area <= 0)
        throw new Error(areaUnavailableReason ?? "The selected boundaries enclose no measurable area.");
    const fill = triangulateSectionCap(regions);
    if (!fill) throw new Error("The fill could not be verified against the measured area.");

    const properties = measureSectionRegionAreaProperties(regions, (a, b) =>
        addVec3(origin, addVec3(scaleVec3(u, a), scaleVec3(v, b))));
    const unit = sources[0].definition.units.position;
    const holeCount = regions.reduce((total, region) => total + region.holes.length, 0);
    const evidence = makeWorkflowEvidence({
        kind: "section-area", label: "Selected section area",
        sources: sources.map(({ definition }) => workflowSource(definition)),
        settings: {
            geometryId: plane.dependency.objectId, geometryRevision: plane.dependency.revision,
            transferId: plane.transfer, group: plane.group, origin, normal, planeTolerance: PLANE_TOLERANCE,
            boundaryTolerance: BOUNDARY_TOLERANCE,
        },
        method: "Polygon integration in the recorded section plane, subtracting holes classified by containment. The principal second moments are measured about the material centroid.",
        warnings: properties ? [] : [SECTION_AREA_PROPERTIES_UNAVAILABLE],
        summary: {
            "Net area": area, "Area unit": unit + "²", "Selected boundaries": sources.length, Regions: regions.length, Holes: holeCount,
            "Centroid x": properties?.centroid.x ?? null, "Centroid y": properties?.centroid.y ?? null,
            "Centroid z": properties?.centroid.z ?? null, "Centroid unit": unit,
            "Minimum principal second moment": properties?.principalMoments[0] ?? null,
            "Maximum principal second moment": properties?.principalMoments[1] ?? null, "Second moment unit": unit + "⁴",
        },
        columns: ["Selected boundary", "Curve revision", "Boundary area"],
        rows: sources.map(({ definition }, i) => [definition.identity.label, definition.identity.curveRevision, loops[i].area]),
        series: [],
    });
    return { area, unit, regionCount: regions.length, holeCount, fill, properties, evidence };
}

export type CurveSectionAreaResult = ReturnType<typeof measureCurveSectionArea>;

/** Fill represents exactly the selected, visible generations in the measured run. */
export function visibleCurveSectionArea(result: CurveSectionAreaResult | null, scene: CurveSceneState) {
    if (!result || scene.selectedIds.length !== result.evidence.sources.length) return null;
    return result.evidence.sources.every(source => scene.selectedIds.includes(source.id)
        && scene.entries.some(entry => entry.visible && entry.id === source.id
            && entry.definition.identity.curveRevision === source.revision && entry.definition.fingerprint === source.fingerprint))
        ? result : null;
}
