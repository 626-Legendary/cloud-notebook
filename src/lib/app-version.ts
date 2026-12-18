import { version } from "../../package.json";

export const appVersion = process.env.APP_VERSION?.trim() || version;
