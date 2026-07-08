import { config } from "./timeline";
import { Playable } from "./engine";
import { fitStage } from "./fit";

// Scale the fixed 640x960 stage into whatever slot the ad lands in.
fitStage();
window.addEventListener("resize", fitStage);
window.addEventListener("orientationchange", fitStage);

// Boot the playable.
new Playable(config);
