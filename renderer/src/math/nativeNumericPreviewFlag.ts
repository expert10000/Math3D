/** Build-time opt-in. Default remains the existing validated legacy preview. */
export const nativeNumericPreviewEnabled = import.meta.env?.VITE_MATH3D_NATIVE_NUMERIC_PREVIEW === "1";
