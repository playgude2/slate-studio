import { Config } from "@remotion/cli/config";

Config.setVideoImageFormat("jpeg");
Config.setOverwriteOutput(true);
// Text-heavy vector frames compress well; CRF 18 keeps the hard edges crisp.
Config.setCrf(18);
