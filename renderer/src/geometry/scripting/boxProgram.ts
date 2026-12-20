import { validSceneId } from "@math3d/core";
import type { GeometryObject } from "../proceduralObjects";

export function boxProgram(box: GeometryObject, selected: boolean) {
  if (box.type !== "box" || !validSceneId(box.id)) throw Error("Choose a box with a supported ID.");
  const { params, transform, material } = box;
  const { x, y, z } = transform.position;
  const id = JSON.stringify(box.id);
  const fields = [
    '"Width"->' + params.width,
    '"Height"->' + params.height,
    '"Depth"->' + params.depth,
    '"Color"->"#' + (material.color ?? 0x8aa4ff).toString(16).padStart(6, "0") + '"',
    '"Opacity"->' + (material.opacity ?? 1),
  ].join(", ");
  const visibility = (box.visible ? "M3DSceneShow" : "M3DSceneHide") + "[" + id + "]";
  const selection = selected ? ["M3DSelect[" + id + "]"] : [];
  return {
    add: [
      "M3DSceneAdd[" + id + ", M3DBox[{" + [x, y, z].join(",") + "}, " + fields + "]]",
      ...(box.visible ? [] : [visibility]),
      ...selection,
    ].join(";\n"),
    edit: ["M3DSceneSet[" + id + ", " + fields + "]", visibility, ...selection].join(";\n"),
  };
}
