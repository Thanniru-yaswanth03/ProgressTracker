'use strict';

/**
 * Allowed ProgressTracker backend origins.
 * Matches manifest host_permissions strictly.
 */
window.PT_CONFIG = {
  ENVS: {
    prod: {
      id: 'prod',
      label: 'Production',
      origin: 'https://progress-tracker-three-pied.vercel.app',
    },
    local: {
      id: 'local',
      label: 'Local development',
      origin: 'http://localhost:3000',
    },
  },
  DEFAULT_ENV: 'prod',
  SYNC_INTERVAL_MS: 30 * 1000,
  REQUEST_TIMEOUT_MS: 8000,
  REFRESH_SKEW_MS: 60 * 1000,
};
