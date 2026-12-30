import { defineCloudflareConfig } from "@opennextjs/cloudflare";

// No ISR or dynamic data cache is used by this app; no remote cache resources needed.
export default defineCloudflareConfig();
