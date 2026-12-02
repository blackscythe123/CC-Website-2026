// This portal's own blocks, keyed by the types declared in ../custom-sections.json (read its $comment first).
// The Head places, hides and renames them in CMS Studio → Sections; what they show is this app's code.
import Viewer from '@/components/xr/Viewer';

export const CUSTOM_SECTIONS = {
  'custom-ar-viewer': <Viewer mode="ar" title="AR Viewer"/>,
  'custom-vr-viewer': <Viewer mode="vr" title="VR Viewer"/>,
};
