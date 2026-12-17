import { qualifyNativeGeometryStudy } from "../surfaceAnalysis/nativeGeometryQualification";
import type { NativeGeometryQualificationRequest, NativeGeometryQualificationReply } from "../surfaceAnalysis/nativeGeometryQualificationJob";

self.onmessage = (event: MessageEvent<NativeGeometryQualificationRequest>) => {
  const { study, deadlineMs } = event.data;
  try {
    self.postMessage({ started: true } satisfies NativeGeometryQualificationReply);
    const qualification = qualifyNativeGeometryStudy(study, study.report.source, { deadlineMs }, phase => self.postMessage({ phase } satisfies NativeGeometryQualificationReply));
    self.postMessage({ ok: true, qualification } satisfies NativeGeometryQualificationReply);
  } catch (error) {
    self.postMessage({ ok: false, error: error instanceof Error ? error.message : "Qualification failed." } satisfies NativeGeometryQualificationReply);
  }
};
