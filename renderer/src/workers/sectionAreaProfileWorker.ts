/// <reference lib="webworker" />
import { sampleSectionAreaProfile, type SectionAreaProfileRequest, type SectionAreaProfileResult } from "../geometry/sectionAreaProfile";

self.onmessage = ({ data }: MessageEvent<SectionAreaProfileRequest>) => {
  let result: SectionAreaProfileResult;
  try {
    result = sampleSectionAreaProfile(data);
  } catch (error) {
    result = { reason: error instanceof Error ? error.message : "The area profile could not be calculated." };
  }
  self.postMessage(result);
};
