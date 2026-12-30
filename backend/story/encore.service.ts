import { Service } from "encore.dev/service";

export default new Service("story");

// Import all API endpoints
import "./generate";
import "./book-api";
import "./generate-from-fairytale";
import "./library-api";
import "./library-audio-api";
import "./character-pool-api";
import "./character-bible";
import "./character-showcase";
import "./character-life-story-api";
import "./character-series-api";
import "./artifact-pool-api";
import "./artifact-treasury-api";
import "./test-story-generation";
import "./analyze-phase-logs";
// REMOVED for security: analyze-recent-stories, auto-test-endpoint, test-artifacts, show-artifacts
import "./run-migration-sql";
import "./debug-last-error";
import "./debug-recent-stories";
import "./log-dump";
import "./proxy-image";
import "./audio-cache";
import "./audio-library";
import "./list";
import "./get";
import "./story-pictures-api";
import "./update";
import "./delete";
import "./markRead";
import "./profile-state";
